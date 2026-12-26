export const MAX_TRAINS = 4;

export function makeNetwork(data, { cardDiscount = { busy: 0.05, quiet: 0.1 } } = {}) {
  const stations = data.st.map(([id, name, full, kn, x, z, underground, alias, hi], i) => ({
    i,
    id,
    name,
    full,
    kn, // in the language of the state
    hi,
    x,
    z,
    underground,
    alias: alias || '',
    lines: [],
  }));
  const byId = Object.fromEntries(stations.map((station) => [station.id, station]));
  const stationsOn = {};
  for (const line in data.lines) {
    stationsOn[line] = data.lines[line].st.map((i) => stations[i]);
    for (const station of stationsOn[line]) station.lines.push(line);
  }

  const nearest = (x, z, count = 1) =>
    stations
      .map((station) => ({ station, metres: Math.hypot(station.x - x, station.z - z) }))
      .sort((a, b) => a.metres - b.metres)
      .slice(0, count);

  // Walking times are estimates: the feed has no real figures. floors: how many to go up, or down when negative
  const changeBetween = (station, from, to) => {
    const rule = data.change?.[station.id];
    if (!rule) return { seconds: 180, floors: 0 };
    const shared = rule.share?.find((platforms) => platforms.includes(from) && platforms.includes(to));
    if (shared) return { seconds: shared[2], samePlatform: true, floors: 0, layout: rule.side };
    return { seconds: rule.t, floors: (rule.floors[to] ?? 0) - (rule.floors[from] ?? 0), layout: rule.side };
  };
  // a change has to save this many seconds to be worth the trouble
  const changePenalty = (change) => (change.samePlatform ? 60 : 180);
  const leastChangeCost = (station) => {
    const rule = data.change?.[station.id];
    return rule ? Math.min(rule.t + 180, ...(rule.share || []).map((platforms) => platforms[2] + 60)) : 360;
  };

  // every order of lines between two stations that never uses a line twice, as [[line, from, to]...]
  const findChains = (from, to) => {
    const found = [];
    const extend = (station, usedLines, legs) => {
      for (const line of station.lines) {
        if (usedLines.includes(line)) continue;
        const reach = (next) => [...legs, [line, station.i, next.i]];
        if (to.lines.includes(line)) found.push(reach(to));
        else if (legs.length < MAX_TRAINS - 1)
          for (const next of stationsOn[line])
            if (next !== station && next.lines.length > 1 && !legs.some((leg) => leg[1] == next.i))
              extend(next, [...usedLines, line], reach(next));
      }
    };
    extend(from, [], []);
    return found;
  };
  const chainCache = new Map();
  const chains = (from, to) => {
    const key = from.i * 1000 + to.i;
    if (!chainCache.has(key)) chainCache.set(key, findChains(from, to));
    return chainCache.get(key);
  };

  // as text, one character each: tens of rupees, or a place in the list of fares
  const fare = (from, to) => {
    const i = from * stations.length + to;
    return data.fareSteps ? data.fareSteps[data.fares.charCodeAt(i) - 48] : 10 * +data.fares[i];
  };
  // by the time of entry
  const cardFare = (price, service, t) => {
    const hour = (t / 3600) % 24,
      isPeak = ['weekday', 'monday'].includes(service) && ((hour >= 8 && hour < 12) || (hour >= 16 && hour < 21));
    return price * (1 - (isPeak ? cardDiscount.busy : cardDiscount.quiet));
  };

  // a planned station that will be much closer to a place than today's nearest one
  const upcomingStation = (x, z, nearestNow) => {
    let best = null;
    if (nearestNow <= 1000) return best;
    for (const [i, line] of data.fut.entries())
      for (const [, sx, sz] of line.st) {
        const metres = Math.hypot(sx - x, sz - z);
        if (metres >= 2200 || metres >= nearestNow * 0.5) continue;
        if (!best || line.year < best.year || (line.year == best.year && metres < best.metres))
          best = { i, name: line.name, year: line.year, metres };
      }
    return best;
  };

  return {
    stations,
    byId,
    nearest,
    changeBetween,
    changePenalty,
    leastChangeCost,
    chains,
    fare,
    cardFare,
    upcomingStation,
  };
}

const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const compass = (fromX, fromZ, toX, toZ) =>
  COMPASS[(Math.round(Math.atan2(toX - fromX, fromZ - toZ) / (Math.PI / 4)) + 8) % 8];

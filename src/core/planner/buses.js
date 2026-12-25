import { WALK_SPEED } from './road.js';

// buses.json keeps its numbers as text, one or two characters each: see tools/build_buses.py
const short = (text, i) => text.charCodeAt(i) - 35,
  long = (text, i) => short(text, i) * 92 + short(text, i + 1);
const LINK_LENGTH = 15,
  FIRST_BUS = 4 * 3600,
  QUARTER = 900;

/** Bus links between a stop at a station and a stop near places */
export function makeBuses(buses, placeCount, exitsOf) {
  const links = [],
    ridesOf = []; // by place: [towards it, away from it], each a list of [link, minutes on foot at the place]
  if (buses) {
    for (let i = 0; i < buses.link.length;) {
      const text = buses.link,
        numberCount = short(text, i + 14),
        stop = long(text, i),
        station = buses.stop[stop][0],
        exit = exitsOf(station)[short(buses.foot, stop * 3)];
      links.push({
        stop,
        placeStop: long(text, i + 2),
        station,
        km: long(text, i + 4) / 20,
        every: short(text, i + 6),
        everyEvening: short(text, i + 7),
        from: FIRST_BUS + short(text, i + 8) * QUARTER,
        until: FIRST_BUS + short(text, i + 9) * QUARTER,
        fare: [long(text, i + 10), long(text, i + 12)],
        exit: exit ? exit.key : -1,
        walk: Math.max(1, Math.round(long(buses.foot, stop * 3 + 1) / WALK_SPEED)),
        numbers: Array.from({ length: numberCount }, (_, n) => buses.num[long(text, i + LINK_LENGTH + n * 2)]),
      });
      i += LINK_LENGTH + numberCount * 2;
    }
    let at = 0;
    const nextRides = () =>
      Array.from({ length: short(buses.plan, at++) }, () => {
        const ride = [long(buses.plan, at), short(buses.plan, at + 2)];
        at += 3;
        return ride;
      });
    for (let place = 0; place < placeCount; place++) ridesOf.push([nextRides(), nextRides()]);
  }

  const stationStop = ({ stop }) => {
    const [, x, z, name] = buses.stop[stop];
    return { name, x, z };
  };
  const placeStop = ({ placeStop: stop }) => ({ name: buses.away[stop], x: buses.xy[stop * 2], z: buses.xy[stop * 2 + 1] });
  return { links, ridesOf, stationStop, placeStop };
}

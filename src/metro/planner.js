import { CITY } from '../core/city.js';
import { clock, date, makeCalendar, now } from './planner/calendar.js';
import { compass, makeNetwork } from './planner/network.js';
import { makeExits } from './planner/exits.js';
import { makeBuses } from './planner/buses.js';
import { makePaths } from './planner/paths.js';
import { makeTimetable } from './planner/timetable.js';
import { INSIDE, makeTripFinder } from './planner/trips.js';
import { makeSearch } from './planner/search.js';

/**
 * Plans trips from door to door, without network and without the 3D scene. A new line or bus route is only new data.
 * data: net.json, buses: buses.json, files: { walks, busways }, which may be filled in later
 */
export function makePlanner(data, buses, files = {}) {
  const calendar = makeCalendar(data.exceptions),
    network = makeNetwork(data, { cardDiscount: CITY.metro.cardDiscount }),
    { stations } = network,
    exits = makeExits(data, stations),
    busLinks = makeBuses(buses, data.places.length, exits.exitsOf),
    timetable = makeTimetable(data, network, calendar),
    tripFinder = makeTripFinder({ data, network, calendar, timetable, exits, buses: busLinks }),
    { pathOf } = makePaths({ files, data, buses, stations, ...exits, ...busLinks }),
    { search, addNames, setWords } = makeSearch({ data, network, exits });

  return {
    stations,
    byId: network.byId,
    nearest: network.nearest,
    upcomingStation: network.upcomingStation,
    fare: network.fare,
    compass,

    exit: exits.exit,
    exitsOf: exits.exitsOf,
    exitGroups: exits.exitGroups,
    placesNearExit: exits.placesNearExit,
    stationStop: busLinks.stationStop,
    placeStop: busLinks.placeStop,
    pathOf,

    now,
    date,
    clock,
    serviceOf: calendar.serviceOf,
    ...timetable,

    INSIDE,
    ...tripFinder,

    search,
    addNames,
    setWords,
  };
}

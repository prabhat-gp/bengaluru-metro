import { planner, state, DAY } from '../state.js';
import { t, stationName, placeName } from '../i18n/index.js';
import { replaceAddress } from './base.js';
import { planTime, syncClock } from './when.js';
import { showView } from './view.js';

// The start and the end of a trip: the planner reads the station, or x, z and i of a place
export const stationEnd = (station) => ({ name: station.name, id: station.id, lines: station.lines, station });
export const placeEnd = ({ name, i, x, z, note }) => ({ name, isPlace: true, i, x, z, note });
export const endName = (end) => {
  if (end.isMe) return t('My location');
  return end.station ? stationName(end.station) : placeName(end.name);
};

export const currentTrip = () => state.result?.ways?.[state.wayIndex]?.trips[state.tripIndex];
export const routeLegs = (trip) => (trip ? trip.legs.map((leg) => [leg.line, leg.from.i, leg.to.i]) : null);

const atStation = (station) => ({ mode: 'here', station, exit: -1, minutes: 0, walk: 0 });
// how the trip on the screen gets to the metro and away from it
export const tripEnds = () => {
  const { alone, isEgress, ways } = state.result;
  if (alone) return isEgress ? [atStation(alone.station), alone] : [alone, atStation(alone.station)];
  const way = ways[state.wayIndex];
  return [way.access, way.trips[state.tripIndex].egress];
};

export const selectWay = (index) => {
  const start = planTime(),
    way = state.result.ways[index];
  way.trips ??= (way.departures || planner.departures(way, start.day, start.t)).filter(
    (trip, i) => !i || !trip.egress.isUnavailable,
  );
  state.wayIndex = index;
  state.tripIndex = way.departures ? way.trips.length - 1 : 0; // to arrive in time, the last one that makes it
};

const keepInAddress = (from, to) => {
  const nameInLink = (end) => (end.isMe ? '' : end.id || 'p:' + end.name),
    params = { from: nameInLink(from), to: nameInLink(to) };
  if (!params.from || !params.to) return;
  replaceAddress('#' + new URLSearchParams(params));
};

// the train somebody picked themselves, by when it leaves
const pickedDeparture = () => {
  const trips = state.result?.ways?.[state.wayIndex]?.trips,
    usual = state.when?.by ? trips?.length - 1 : 0;
  return trips && state.tripIndex != usual ? currentTrip()?.dep : null;
};
/** keepView: the map stays where it is. keepTrain: and so does the train that was picked */
export const findTrip = (keepView, keepTrain) => {
  const { from, to, when } = state,
    start = planTime(),
    now = planner.now(),
    chosenWay = keepView && state.wayIndex && state.result?.ways?.[state.wayIndex]?.id,
    departure = keepTrain ? pickedDeparture() : null,
    isSamePlace = from.name == to.name && !from.isPlace == !to.isPlace && !from.isMe;
  let found = null;
  if (!isSamePlace)
    found = when?.by
      ? planner.tripBy(from, to, start.day, start.t, now.day * DAY + now.t)
      : planner.trip(from, to, start.day, start.t);

  if (!keepView) state.exitKey = null;
  state.openStep = null;
  state.noMetro = Boolean(found?.noMetro);
  state.isApart = Boolean(found?.isApart);
  state.direct = found?.onFoot || found?.noMetro || null;
  state.result = state.direct ? null : found;
  state.reason = found ? '' : isSamePlace ? 'same' : 'none';
  if (state.result?.ways) {
    const index = chosenWay ? found.ways.findIndex((way) => way.id == chosenWay) : 0;
    if (index > 0) selectWay(index);
    if (index < 1 || !currentTrip()) selectWay(0);
    const picked = departure === null ? -1 : state.result.ways[state.wayIndex].trips.findIndex((trip) => trip.dep == departure);
    if (picked >= 0) state.tripIndex = picked;
    if (!currentTrip()) {
      state.result = null;
      state.reason = 'none';
    }
  }
  keepInAddress(from, to);
  syncClock();
  showView('trip', keepView ? 'same trip' : true);
};

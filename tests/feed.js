import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const fieldsOf = (line) => [...line.matchAll(/(?:^|,)(?:"([^"]*)"|([^,]*))/g)].map(([, quoted, plain]) => quoted ?? plain);
const readTable = (folder, name) => {
  const [head, ...rows] = readFileSync(join(folder, `${name}.txt`), 'utf8')
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
    .map(fieldsOf);
  return rows.map((row) => Object.fromEntries(head.map((key, i) => [key, row[i]])));
};
export const toSeconds = (time) => {
  const [hours, minutes, seconds = 0] = time.split(':').map(Number);
  return hours * 3600 + minutes * 60 + seconds;
};

/**
 * The timetable feed, read without any code of the app: { trains, fares, services }.
 * train: { service, line, calls: [{ station, platform, arr, dep }] }, services: Map of 'yyyymmdd' to the kind of service
 */
export function readFeed(folder) {
  const stops = new Map(readTable(folder, 'stops').map((stop) => [stop.stop_id, stop])),
    stationOf = (id) => stops.get(id)?.parent_station || id,
    trains = new Map(
      readTable(folder, 'trips').map((trip) => [trip.trip_id, { service: trip.service_id, line: trip.route_id, calls: [] }]),
    );
  const times = readTable(folder, 'stop_times').sort((a, b) => a.stop_sequence - b.stop_sequence);
  for (const { trip_id, stop_id, arrival_time, departure_time } of times)
    trains.get(trip_id).calls.push({
      station: stationOf(stop_id),
      platform: stops.get(stop_id).platform_code,
      arr: toSeconds(arrival_time),
      dep: toSeconds(departure_time),
    });

  const prices = new Map(readTable(folder, 'fare_attributes').map(({ fare_id, price }) => [fare_id, Number(price)])),
    fares = readTable(folder, 'fare_rules').map(({ fare_id, origin_id, destination_id }) => ({
      from: stationOf(origin_id),
      to: stationOf(destination_id),
      price: prices.get(fare_id),
    }));
  return { trains: [...trains.values()], fares, services: readCalendar(folder) };
}

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
function readCalendar(folder) {
  const rules = readTable(folder, 'calendar'),
    services = new Map();
  for (const rule of rules)
    for (const date = toDate(rule.start_date); dateKey(date) <= rule.end_date; date.setUTCDate(date.getUTCDate() + 1))
      if (rule[WEEKDAYS[date.getUTCDay()]] == '1') services.set(dateKey(date), rule.service_id);
  for (const { service_id, date, exception_type } of readTable(folder, 'calendar_dates'))
    if (exception_type == '1') services.set(date, service_id);
  return services;
}
export const toDate = (key) => new Date(`${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6)}T00:00Z`);
const dateKey = (date) => date.toISOString().slice(0, 10).replaceAll('-', '');

/** The feed leaves out some last trains. BMRCL's own times are in tools/data/last_trains.json: the last train of the feed goes again */
export function addLastTrains(trains, ends) {
  for (const [service, line, from, to, , last, gapMinutes] of ends) {
    const lastOfFeed = trains
        .filter((train) => train.service == service && train.line == line)
        .filter(({ calls }) => calls[0].station == from && calls.at(-1).station == to)
        .reduce((a, b) => (b.calls[0].arr > a.calls[0].arr ? b : a)),
      later = toSeconds(last) - lastOfFeed.calls[0].arr;
    if (later <= 0) continue;
    const calls = lastOfFeed.calls.map((call) => ({ ...call, arr: call.arr + later, dep: call.dep + later }));
    if (later * 2 >= gapMinutes * 60) trains.push({ service, line, calls });
    else lastOfFeed.calls = calls;
  }
}

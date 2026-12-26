import { network, planner, scene, state, DAY } from '../state.js';
import { t, tn, stationName } from '../i18n/index.js';
import { esc } from './base.js';
import { icons } from './icons.js';
import {
  clock,
  countdown,
  duration,
  minutes,
  minutesShort,
  distance,
  dayName,
  fareText,
  commaList,
  changeCount,
  badge,
  badges,
  lineName,
} from './format.js';
import { exitName, sideOf, googleMapsLink } from './exits.js';
import { cityTime } from './when.js';
import { currentTrip, endName, tripEnds } from './trip.js';
import { stepsHtml } from './steps.js';

const LONG_WAIT = 45 * 60,
  MORNING = 2.5 * 3600, // the last trains of the evening have gone
  NOON = 12 * 3600;

const note = (html) => `<p class="note">${html}</p>`;
const quiet = (html) => `<p class="quiet">${html}</p>`;
const rideButton = () => `<button class="btn" data-action="ride">${icons.play}${t('Ride along')}</button>`;

const roadChip = ({ mode, minutes: time }) =>
  mode == 'here' ? '' : `<span class="road-part">${icons[mode]}${minutesShort(time)}</span>`;
const exitChip = (egress, isPlace) => {
  const exit = planner.exit(isPlace ? egress.exit : state.exitKey);
  if (exit) {
    const name = exit.letter ? `${t('Exit')}<b>${esc(exit.letter)}</b>` : exitName(exit);
    return `<button class="exit-sign" data-exit="${exit.key}">${name}</button>`;
  }
  if (isPlace) return `<span class="exit-sign">${t('Exit on the {side}', { side: sideOf(egress.station, state.to) })}</span>`;
  const canChoose = planner.exitsOf(egress.station.i).length > 1;
  return canChoose ? `<button class="exit-sign secondary" data-action="exits">${t('Choose exit')}</button>` : '';
};
const chipLine = (chips) => {
  const items = chips.filter(Boolean).map((chip, i) => `<span>${i ? icons.chev : ''}${chip}</span>`);
  return `<div class="chain">${items.join('')}</div>`;
};

const aloneSummary = ({ alone, isEgress }) => {
  const title = t({ walk: '{time} on foot', bus: '{time} by bus', auto: '{time} by auto' }[alone.mode], {
    time: duration(planner.leadSeconds(alone)),
  });
  return `<div class="summary-head"><h2>${title}</h2></div>${chipLine([roadChip(alone), isEgress && exitChip(alone, true)])}`;
};
export const summaryHtml = () => {
  const { result, when, to } = state;
  if (!result) return '';
  if (result.alone) return aloneSummary(result);

  const trip = currentTrip(),
    [access, egress] = tripEnds(),
    now = cityTime(),
    leave = trip.dep - planner.leadSeconds(access),
    arrive = trip.arr + planner.leadSeconds(egress),
    arrivalDay = trip.day + Math.floor(arrive / DAY),
    daysLater = arrivalDay - planner.now().day,
    dayText = daysLater == 1 && !when ? t('tomorrow') : dayName(arrivalDay);
  const wait = leave + (trip.day - now.day) * DAY - now.t,
    isSoon = !when && wait > -60 && wait < 5400,
    waitText = wait < 45 ? t('now') : t('in {time}', { time: countdown(wait) });
  const onRoad = [access, egress].filter(({ fare }) => fare),
    price = fareText([0, 1].map((i) => onRoad.reduce((sum, { fare }) => sum + fare[i], trip.fare)));

  const title = t('Arrive {time}', { time: clock(arrive) }) + (daysLater > 0 ? ` <small>${dayText}</small>` : ''),
    lines = trip.legs.map((leg) => badge(leg.line, 'large')),
    details = commaList(
      t('Leave {time}', { time: clock(leave) }) + (isSoon ? ` (${waitText})` : ''),
      changeCount(trip.legs.length - 1),
      onRoad.length ? t('about {time}', { time: price }) : price,
    );
  return (
    `<div class="summary-head"><h2>${title}</h2><b class="digits">${duration(arrive - leave)}</b></div>` +
    chipLine([roadChip(access), ...lines, exitChip(egress, to.isPlace), roadChip(egress)]) +
    `<p class="quiet digits">${details}</p>`
  );
};
export const actionsHtml = () => {
  const steps = `<button class="btn secondary" data-action="steps">${t('Steps')}</button>`;
  return steps + (scene && !state.result.alone ? rideButton() : '');
};

// the other ways, each with what it is better at than the best one
const wayName = ({ access, egress, trip }) => {
  const [best] = state.result.ways,
    isWalkAsBefore = access.mode == 'walk' && best.access.mode == 'walk' && access.station == best.access.station,
    placeOf = ({ station }) => ({ place: esc(stationName(station)) });
  const start =
      access.mode != 'here' &&
      !isWalkAsBefore &&
      t({ walk: 'Walk to {place}', bus: 'Bus to {place}', auto: 'Auto to {place}' }[access.mode], placeOf(access)),
    end =
      egress.mode != 'here' &&
      t({ walk: 'Walk from {place}', bus: 'Bus from {place}', auto: 'Auto from {place}' }[egress.mode], placeOf(egress));
  return commaList(start, end) || trip.legs.map((leg) => lineName(leg.line)).join(', ');
};
const advantages = (way) => {
  const [best] = state.result.ways,
    faster = Math.round(best.minutes - way.minutes),
    cheaper = best.fare - way.fare,
    fewerChanges = best.changes - way.changes,
    lessWalking = best.walk - way.walk;
  return [
    faster > 2 && t('{n} min faster', { n: faster }),
    cheaper > 0 && t('₹{n} cheaper', { n: cheaper }),
    fewerChanges > 0 && tn('{n} change less', '{n} changes less', fewerChanges),
    lessWalking > 3 && t('{n} min less walking', { n: lessWalking }),
  ]
    .filter(Boolean)
    .slice(0, 2)
    .join(', ');
};
const otherWaysHtml = () => {
  const rows = state.result.ways.map((way, i) => {
    if (i == state.wayIndex) return '';
    const name = i ? wayName(way) : t('Best way: {x}', { x: wayName(way) }),
      details = i ? advantages(way) : t('Best mix of time, price, walking and changes');
    return (
      `<button class="row way" data-way="${i}"><span><b>${name}</b><small>${details}</small></span>` +
      `<span class="digits"><b>${duration(way.minutes * 60)}</b><small>₹${way.fare}</small></span></button>`
    );
  });
  if (rows.length < 2) return '';
  return `<div id="other-ways"><h3>${t('Other ways')}</h3><div class="list">${rows.join('')}</div></div>`;
};

const autoRow = ({ km, auto, fare }, title) =>
  `<div class="list"><div class="row way static"><span><b>${title}</b>` +
  `<small>${t('No metro, {far}', { far: distance(km * 1000) })}</small></span>` +
  `<span class="digits"><b>${duration(auto * 60)}</b><small>₹${fare}</small></span></div></div>`;

// a line being built that will stop closer to a place
const upcomingNote = (candidates) => {
  for (const [place, metres] of candidates) {
    const upcoming = planner.upcomingStation(place.x, place.z, metres);
    if (!upcoming) continue;
    const line = network.fut[upcoming.i],
      values = { line: lineName(line.k), place: esc(endName(place)), year: line.year },
      text =
        place.note == 'airport'
          ? t('No metro reaches the airport yet. The {line} is planned to, in {year}.', values)
          : t('The {line} is planned to stop closer to {place}, in {year}.', values);
    return note(`${text} <button class="text-button" data-future="${upcoming.i}">${t('See it')}</button>`);
  }
  return '';
};

const mapsLink = (mode) => googleMapsLink(state.from.station || state.from, state.to.station || state.to, mode);

const onFootHtml = ({ walk }) => {
  const names = { a: esc(endName(state.from)), b: esc(endName(state.to)) },
    title = t('{time} walk', { time: minutes(walk) });
  return (
    `<div><h2>${title}</h2>${quiet(t('{a} and {b} are so close that no train is quicker.', names))}</div>` + mapsLink('walking')
  );
};
const noMetroHtml = (direct) => {
  const places = [state.from, state.to]
    .filter((end) => end.isPlace)
    .map((place) => ({ place, ...planner.nearest(place.x, place.z)[0] }));
  const rows = places.map(({ place, station, metres }) => {
    const details = t('Nearest station to {place}, {far} by road', { place: esc(endName(place)), far: distance(metres * 1.3) });
    return (
      `<button class="row" data-station="${station.i}">${badges(station.lines)}` +
      `<span><b>${esc(stationName(station))}</b><small>${details}</small></span></button>`
    );
  });
  const title = `<h2>${t('No metro for this trip yet')}</h2>`;
  return (
    `<div>${title}${quiet(state.isApart ? t('The metro lines at both ends do not meet yet.') : t('Going to a station and back would be as far as going straight there.'))}</div>` +
    autoRow(direct, t('Auto all the way')) +
    mapsLink('driving') +
    `<div class="list">${rows.join('')}</div>` +
    upcomingNote(places.reverse().map(({ place, metres }) => [place, metres]))
  );
};
const aloneHtml = ({ alone, isEgress, direct }) => {
  const place = isEgress ? state.to : state.from,
    names = { station: esc(stationName(alone.station)), place: esc(endName(place)) },
    canWalk = alone.mode != 'walk' && direct.walk <= 40;
  const text =
    t('{station} is the best station for {place}, so no train is needed.', names) +
    (canWalk ? ' ' + t('On foot it’s about {time}.', { time: minutes(direct.walk) }) : '');
  return quiet(text) + stepsHtml();
};

const closedNote = (direct, firstTrip, daysLater) => {
  const { day, t: time } = cityTime(),
    isRunning = planner.running(day, time).length > 0,
    isEarly = time > MORNING && time < NOON;
  const title = isRunning
    ? isEarly
      ? t('No trains from here yet')
      : t('The last train has gone')
    : state.when
      ? t('The metro is closed then')
      : t('The metro is closed now');
  const dayText = daysLater == 1 ? t('tomorrow') : dayName(day + daysLater),
    first = {
      place: esc(stationName(firstTrip.legs[0].from)),
      time: clock(firstTrip.dep) + (daysLater ? ' ' + dayText : ''),
    };
  const text = t(
    isRunning && !isEarly ? 'The next one leaves {place} at {time}.' : 'The first one leaves {place} at {time}.',
    first,
  );
  const auto = autoRow(direct, state.when ? t('Auto at that time') : t('Auto now'));
  return `<div class="note"><b>${title}</b><br>${text}</div>${auto}`;
};

const timesHtml = ({ trips }) => {
  const buttons = trips.map(
    ({ dep }, i) => `<button class="digits" data-departure="${i}" aria-pressed="${i == state.tripIndex}">${clock(dep)}</button>`,
  );
  return `<div class="times" role="group" aria-label="${t('Train times')}">${buttons.join('')}</div>`;
};
const priceHtml = (trip, connections) => {
  const onRoad = connections.filter(({ fare }) => fare),
    byCard = Math.round(trip.cardFare),
    metro = t('Metro ₹{n}', { n: trip.fare }) + (byCard < trip.fare ? ', ' + t('or ₹{n} by card', { n: byCard }) : ''),
    fares = onRoad
      .filter(({ fare }) => fareText(fare))
      .map(({ mode, fare }) => t(mode == 'bus' ? 'Bus {x}' : 'Auto {x}', { x: fareText(fare) })),
    isUnknown = fares.length < onRoad.length; // the bus timetable has no price for some routes
  const parts = [metro, ...fares, ...(isUnknown ? [t('Bus fare extra')] : [])];
  return `<p class="quiet digits">${parts.join('. ')}.${onRoad.length ? ' ' + t('Times on the road are averages for this hour.') : ''}</p>`;
};

const waysHtml = (result) => {
  const { ways, late, closed, direct } = result,
    { from, to, when, wayIndex, tripIndex } = state,
    trip = currentTrip(),
    [access, egress] = tripEnds(),
    now = cityTime(),
    leave = trip.dep - planner.leadSeconds(access) + (trip.day - now.day) * DAY,
    wait = leave - now.t,
    lastBack = planner.lastTrip(egress.station.i, access.station.i, trip.day);
  const upcoming = [
    [to, egress],
    [from, access],
  ]
    .filter(([end, connection]) => end.isPlace && connection.mode != 'walk')
    .map(([end, connection]) => [end, connection.metres]);

  const parts = [];
  if (late) parts.push(note(t('Nothing gets you there by then. These are the first trains that go.')));
  else if (closed) parts.push(closedNote(closed, ways[wayIndex].trips[0], Math.floor(leave / DAY)));
  parts.push(timesHtml(ways[wayIndex]));
  if (direct.isBetter && !closed) {
    const auto = { time: duration(direct.auto * 60), n: direct.fare };
    parts.push(
      note(t('The metro is a long way round for this trip. An auto all the way takes about {time} and costs ₹{n}.', auto)),
    );
  }
  if (!closed && !when && !tripIndex && wait > LONG_WAIT)
    parts.push(note(t('The next train leaves in {time}.', { time: duration(wait) })));
  parts.push(stepsHtml(), priceHtml(trip, [access, egress]), otherWaysHtml(), upcomingNote(upcoming));
  if (lastBack) {
    const values = { place: esc(stationName(egress.station)), time: clock(lastBack.dep) };
    parts.push(`<p class="quiet digits">${t('Last train back leaves {place} at {time}.', values)}</p>`);
  }
  if (scene) parts.push(`<div class="buttons sticky">${rideButton()}</div>`);
  return parts.join('');
};

export const tripHtml = () => {
  const { result, direct, noMetro, reason } = state;
  if (result) return result.alone ? aloneHtml(result) : waysHtml(result);
  if (noMetro) return noMetroHtml(direct);
  if (direct) return onFootHtml(direct);
  return note(reason == 'same' ? t('Start and end are the same place.') : t('No trains run between these at that time.'));
};

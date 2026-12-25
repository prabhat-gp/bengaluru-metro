import { planner, state } from '../state.js';
import { t, stationName } from '../i18n/index.js';
import { esc } from './base.js';
import { icons } from './icons.js';
import {
  clock,
  clockShort,
  duration,
  minutes,
  distance,
  fareText,
  frequency,
  orList,
  commaList,
  stopCount,
  badge,
  lineName,
  lineColour,
  exitBadge,
} from './format.js';
import { exitRow, exitList, exitName, exitSide, noExitNote, gateNote, accessMapsLink } from './exits.js';
import { platformPicture, changeText, crossingText } from './platforms.js';
import { planTime } from './when.js';
import { currentTrip, endName, tripEnds } from './trip.js';

const iconMark = (name) => `<span class="step-icon">${icons[name]}</span>`;
const platformMark = (platform) => `<span class="platform-mark"><small>${t('Platform')}</small>${esc(platform)}</span>`;
const exitMark = (exit, isEntrance) =>
  exit ? `<span class="exit-mark"><small>${t(isEntrance ? 'Entrance' : 'Exit')}</small>${exitBadge(exit)}</span>` : '';
const paragraph = (html) => `<p>${html}</p>`;

const autoText = ({ minutes: time, fare }) => commaList(t('about {time}', { time: minutes(time) }), fareText(fare));
const walkToStop = (walk, stop) => t('{time} walk to the bus stop “{x}”', { time: minutes(walk), x: esc(stop.name) });

const busStep = (time, connection, from, to) => {
  const { bus, wait, ride, fare, every } = connection;
  return {
    time,
    kind: 'road',
    mark: iconMark('bus'),
    title: t('Bus {x}', { x: esc(orList(bus.numbers)) }),
    text: commaList(t('about {time} with the wait', { time: minutes(wait + ride) }), fareText(fare)),
    details: paragraph(
      t('From “{a}”, {every}. Get off at “{b}”.', { a: esc(from.name), b: esc(to.name), every: frequency(every) }),
    ),
  };
};

const accessSteps = (access, origin, start) => {
  const { mode, station, walk, placeWalk, stationWalk } = access,
    entrance = planner.exit(access.exit),
    place = esc(stationName(station)),
    first = { time: start, title: esc(endName(origin)), look: { walk: 'access' } };
  const entering = {
    look: { walk: 'access' },
    right: exitMark(entrance, true),
    note: gateNote(entrance, station, start + planner.leadSeconds(access) - planner.INSIDE * 60),
    details:
      (entrance ? exitRow(entrance, true) : noExitNote(station, origin)) +
      paragraph(t('Then {time} to the platform.', { time: minutes(planner.INSIDE) })) +
      accessMapsLink(access, origin, false),
  };
  if (mode == 'walk') {
    const text = t('{time} walk to {place}', { time: minutes(walk), place });
    return [{ ...first, kind: 'walk', mark: iconMark('walk'), text, ...entering }];
  }
  if (mode == 'auto') {
    const text = t('Auto to {place}, {far}: {x}', { place, far: distance(access.km * 1000), x: autoText(access) });
    return [{ ...first, kind: 'road', mark: iconMark('auto'), text, ...entering }];
  }
  const boarding = planner.placeStop(access.bus),
    alighting = planner.stationStop(access.bus),
    atStop = start + placeWalk * 60;
  return [
    { ...first, kind: 'walk', mark: iconMark('walk'), text: walkToStop(placeWalk, boarding) },
    busStep(atStop, access, boarding, alighting),
    {
      time: atStop + (access.wait + access.ride) * 60,
      kind: 'walk',
      mark: iconMark('walk'),
      title: esc(alighting.name),
      text: t('{time} walk to {place}', { time: minutes(stationWalk), place }),
      ...entering,
    },
  ];
};

const egressSteps = (egress, destination, start) => {
  const { mode, station, walk, placeWalk, stationWalk } = egress,
    exit = planner.exit(egress.exit),
    atStreet = start + planner.INSIDE * 60;
  const leaving = (next) => ({
    time: start,
    kind: mode == 'walk' ? 'walk' : 'change',
    mark: iconMark('out'),
    title: esc(stationName(station)),
    text: commaList(exit && exitName(exit), exit && exitSide(exit, false, true), next) || t('Leave the station'),
    right: exitMark(exit),
    note: gateNote(exit, station, atStreet),
    details:
      (exit ? exitRow(exit) : noExitNote(station, destination, true)) +
      paragraph(t('{time} to the street.', { time: minutes(planner.INSIDE) })) +
      accessMapsLink(egress, destination, true),
    look: { walk: 'egress' },
  });
  const arrival = {
    time: start + planner.leadSeconds(egress),
    kind: 'end',
    mark: iconMark('pin'),
    title: esc(endName(destination)),
  };
  if (mode == 'walk') return [leaving(t('{time} walk', { time: minutes(walk) })), arrival];
  if (mode == 'auto') {
    const text = commaList(distance(egress.km * 1000), autoText(egress));
    return [leaving(), { time: atStreet, kind: 'road', mark: iconMark('auto'), title: t('Auto'), text }, arrival];
  }
  const boarding = planner.stationStop(egress.bus),
    alighting = planner.placeStop(egress.bus),
    atStop = atStreet + stationWalk * 60;
  return [
    leaving(walkToStop(stationWalk, boarding)),
    busStep(atStop, egress, boarding, alighting),
    {
      time: atStop + (egress.wait + egress.ride) * 60,
      kind: 'walk',
      mark: iconMark('walk'),
      title: esc(alighting.name),
      text: t('{time} walk', { time: minutes(placeWalk) }),
    },
    arrival,
  ];
};

const trainStep = (leg, index) => {
  const stops = leg.stops.slice(1).map(({ station, arr }) => {
    const name = `<button data-station="${station.i}">${esc(stationName(station))}</button>`;
    return `<li>${name}<span class="digits">${clock(arr)}</span></li>`;
  });
  return {
    time: leg.dep,
    kind: 'train',
    colour: lineColour(leg.line),
    mark: badge(leg.line, 'large'),
    title: t('{line} to {place}', { line: lineName(leg.line), place: esc(stationName(leg.towards)) }),
    text: t('From {place}, {stops}, {time}', {
      place: esc(stationName(leg.from)),
      stops: stopCount(stops.length),
      time: duration(leg.arr - leg.dep),
    }),
    right: platformMark(leg.platform),
    details: `<ol class="stops">${stops.join('')}</ol>`,
    look: { leg: index },
  };
};

const changeStep = (previous, leg, index) => {
  const { change } = leg,
    wait = Math.round((leg.dep - previous.arr - change.seconds) / 60),
    how = crossingText(change);
  return {
    time: previous.arr,
    kind: 'walk',
    mark: iconMark('change'),
    title: t('Change at {place}', { place: esc(stationName(leg.from)) }),
    text: change.samePlatform
      ? t('Same platform, {how}', { how })
      : t('Platform {a} to {b}: {how}', { a: esc(previous.exitPlatform), b: esc(leg.platform), how }),
    details:
      paragraph(changeText(previous, leg)) +
      platformPicture(change, previous.exitPlatform, leg.platform) +
      (wait > 0 ? paragraph(t('Then {time} to wait.', { time: minutes(wait) })) : ''),
    look: { change: index },
  };
};

const lastStation = (station, time) => {
  const exit = planner.exit(state.exitKey),
    question = planner.exitsOf(station.i).length > 1 ? t('Which exit do you need?') : '';
  return {
    time,
    kind: 'end',
    mark: iconMark('out'),
    title: esc(stationName(station)),
    text: exit ? commaList(exitName(exit), exitSide(exit, false, true)) : question,
    right: exitMark(exit),
    note: gateNote(exit, station, time + planner.INSIDE * 60),
    details: exitList(station),
    look: { walk: 'egress' },
  };
};

/** note: a warning under the step. details: what a tap opens. look: what the map shows then */
export const tripSteps = () => {
  const { from, to, result } = state,
    { alone, isEgress } = result,
    [access, egress] = tripEnds();
  if (alone) {
    const start = planTime().t;
    if (isEgress) return egressSteps(alone, to, start);
    const time = start + planner.leadSeconds(alone),
      title = esc(stationName(alone.station));
    return [...accessSteps(alone, from, start), { time, kind: 'end', mark: iconMark('pin'), title }];
  }
  const { dep, arr, legs } = currentTrip();
  return [
    ...(from.isPlace ? accessSteps(access, from, dep - planner.leadSeconds(access)) : []),
    ...legs.flatMap((leg, i) => [...(i ? [changeStep(legs[i - 1], leg, i)] : []), trainStep(leg, i)]),
    ...(to.isPlace ? egressSteps(egress, to, arr) : [lastStation(egress.station, arr)]),
  ];
};

const stepHtml = (step, index) => {
  const { time, kind, colour, mark, title, text, right = '', note, details } = step,
    isOpen = state.openStep == index;
  const row =
    `<span class="digits step-time">${clockShort(time)}</span>${mark}` +
    `<span class="step-text"><b>${title}</b>${text ? `<small>${text}</small>` : ''}</span>${right}`;
  const body = details
    ? `<button class="step-row" data-step="${index}" aria-expanded="${isOpen}">${row}${icons.down}</button>` +
      (isOpen ? `<div class="step-details">${details}</div>` : '')
    : `<div class="step-row">${row}</div>`;
  const style = colour ? ` style="--colour:${colour}"` : '';
  return `<li class="step ${kind}"${style}>${body}${note ? `<p class="gate-note">${note}</p>` : ''}</li>`;
};
export const stepsHtml = () => `<ol class="steps">${tripSteps().map(stepHtml).join('')}</ol>`;

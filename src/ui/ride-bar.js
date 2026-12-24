import { planner, state } from '../state.js';
import { t, stationName } from '../i18n/index.js';
import { esc } from './base.js';
import { icons } from './icons.js';
import { badge, clock, commaList, countdown, lineColour, lineName, minutes } from './format.js';
import { accessMapsLink, exitList, exitName, exitSide, gateNote, noExitNote } from './exits.js';
import { changeText, platformPicture } from './platforms.js';
import { endName } from './trip.js';

const button = (action, label, isOutlined) =>
  `<button class="btn${isOutlined ? ' secondary' : ''}" data-action="${action}">${label}</button>`;
const controls = (...buttons) => `<div class="ride-buttons">${buttons.join('')}</div>`;
const capital = (text) => text.replace(/^./, (letter) => letter.toUpperCase());

const legProgress = ({ legIndex, stage }, leg, index, now) => {
  if (stage == 'out' || index < legIndex) return 1;
  if (stage == 'in' || index > legIndex) return 0;
  return stage == 'change' ? 1 : Math.max(0, Math.min(1, (now - leg.dep) / (leg.arr - leg.dep)));
};
const legHtml = (ride, leg, index, now) => {
  const seconds = leg.arr - leg.dep,
    progress = legProgress(ride, leg, index, now),
    isFirst = index == 0,
    isLast = index == ride.trip.legs.length - 1,
    isChangingHere = ride.stage == 'change' && ride.legIndex == index - 1;
  const stopHtml = ({ station, arr }, position) => {
    const share = position ? (arr - leg.dep) / seconds : 0,
      isEnd = position == 0 || position == leg.stops.length - 1,
      isPassed = progress >= share - 0.002 && (progress > 0 || ride.stage != 'in'),
      name = esc(stationName(station));
    return (
      `<button class="stop${isEnd ? ' big' : ''}${isPassed ? ' passed' : ''}" style="left:${(share * 100).toFixed(1)}%"` +
      ` data-stop="${index},${position}" title="${name}" aria-label="${name}"></button>`
    );
  };
  return (
    (isFirst ? '' : `<span class="walk-mark change${isChangingHere ? ' current' : ''}">${icons.change}</span>`) +
    `<div class="leg" style="flex:${seconds};--colour:${lineColour(leg.line)}"><i style="width:${(progress * 100).toFixed(1)}%"></i>` +
    leg.stops.map(stopHtml).join('') +
    (isFirst ? `<span class="stop-name first">${esc(stationName(leg.from))}</span>` : '') +
    `<span class="stop-name ${isLast ? 'last' : 'change'}">${esc(stationName(leg.to))}</span></div>`
  );
};
const stopsLine = (ride, now) => {
  const { trip, stage } = ride,
    stopCount = trip.legs.reduce((sum, leg) => sum + leg.stops.length, 0),
    walkMark = (className) => `<span class="walk-mark${className}">${icons.walk}</span>`;
  return (
    `<div class="stop-line" style="--stops:${stopCount}">` +
    (state.from.isPlace ? walkMark(stage == 'in' ? ' current' : '') : '') +
    trip.legs.map((leg, index) => legHtml(ride, leg, index, now)).join('') +
    `${state.to.isPlace ? walkMark(stage == 'out' ? ' current' : '') : ''}</div>`
  );
};

const walkingIn = ({ trip, access }) => {
  const [leg] = trip.legs,
    entrance = planner.exit(access.exit),
    platform = {
      a: esc(leg.platform),
      line: lineName(leg.line),
      place: esc(stationName(leg.towards)),
      time: clock(leg.dep),
    };
  return {
    caption: t('First'),
    title: t({ walk: 'Walk to {place}', bus: 'Take the bus to {place}', auto: 'Take an auto to {place}' }[access.mode], {
      place: esc(stationName(access.station)),
    }),
    text:
      commaList(minutes(access.minutes), entrance && exitName(entrance, true)) +
      `. ${t('Then platform {a} for the {line} to {place}, at {time}.', platform)}`,
    side: controls(button('endRide', t('End ride'), true), button('getIn', t('Get on the train'))),
  };
};
const arrived = ({ trip, egress }) => {
  const { station } = egress,
    { to } = state,
    caption = t('You’re at {place}', { place: esc(stationName(station)) }),
    side = controls(button('ride', t('Ride again'), true), button('endRide', t('Done')));
  if (!to.isPlace) {
    const canChoose = planner.exitsOf(station.i).length > 1;
    return {
      caption,
      title: t('You’ve arrived'),
      text: canChoose ? t('Which exit do you need?') : '',
      side,
      extra: `<div class="ride-exits">${exitList(station)}</div>`,
    };
  }
  const exit = planner.exit(egress.exit),
    way = t({ walk: 'then {time} walk to {place}', bus: 'then a bus to {place}', auto: 'then an auto to {place}' }[egress.mode], {
      time: minutes(egress.walk),
      place: esc(endName(to)),
    }),
    exitTitle = exit && (exit.letter ? t('Take exit {l}', { l: esc(exit.letter) }) : exitName(exit));
  return {
    caption,
    title: exitTitle || t('Leave the station'),
    text: t('{x}. You’d be there at {time}.', {
      x: capital(commaList(exit && exitSide(exit, false, true), way)),
      time: clock(trip.arr + planner.leadSeconds(egress)),
    }),
    note: gateNote(exit, station, trip.arr + planner.INSIDE * 60),
    side,
    extra: (exit ? '' : noExitNote(station, to, true)) + accessMapsLink(egress, to, true),
  };
};
const changing = ({ trip, legIndex }) => {
  const [leg, next] = trip.legs.slice(legIndex);
  return {
    caption: t('Change here'),
    title: esc(stationName(leg.to)),
    text: changeText(leg, next),
    side:
      `<div class="ride-platforms">${platformPicture(next.change, leg.exitPlatform, next.platform)}` +
      `${controls(button('endRide', t('End ride'), true), button('skip', t('Board now')))}</div>`,
  };
};

const iconButton = (attributes, icon, label, className = '') =>
  `<button class="round-button${className}" ${attributes} title="${label}" aria-label="${label}">${icons[icon]}</button>`;
const rideControls = ({ paused, speed, driverView }) =>
  controls(
    iconButton('data-action="pause"', paused ? 'play' : 'pause', paused ? t('Go on') : t('Pause')),
    iconButton('data-action="skip"', 'next', t('Next stop')),
    `<button class="round-button digits floating" data-action="speed" title="${t('Speed')}" aria-label="${t('Speed')}: ${speed}×">${speed}×</button>`,
    driverView
      ? iconButton('data-cab="0"', 'outside', t('Outside view'), ' floating')
      : iconButton('data-cab="1"', 'cab', t('Driver’s view'), ' floating'),
    iconButton('data-action="endRide"', 'x', t('End ride')),
  );
const getOffHere = (egress) => {
  const exit = state.to.isPlace && planner.exit(egress.exit),
    letter = exit?.letter && `<span class="exit-sign">${t('Exit')}<b>${esc(exit.letter)}</b></span> ${exitSide(exit)}`;
  return `<span class="get-off">${t('Get off here')}</span>${exit ? letter || `<b>${exitName(exit)}</b> ` : ''}`;
};
const onTrain = (ride, now) => {
  const { trip, egress, legIndex } = ride,
    [leg, nextLeg] = trip.legs.slice(legIndex),
    next = leg.stops.find((stop, i) => i > 0 && stop.arr > now) || leg.stops.at(-1),
    here = leg.stops.find((stop) => now >= stop.arr && now <= stop.dep + 3),
    stop = here || next,
    isLastStop = stop == leg.stops.at(-1),
    stopsLeft = leg.stops.length - 1 - leg.stops.indexOf(next),
    wait = next.arr - now;
  const goal = () => {
    if (!nextLeg) return t('Get off at {place}', { place: esc(stationName(egress.station)) });
    const line = lineName(nextLeg.line);
    if (isLastStop) return t('Get ready to change to the {line}, platform {a}', { line, a: esc(nextLeg.platform) });
    return t('Change at {place} for the {line}', { place: esc(stationName(leg.to)), line });
  };
  const details = [
    goal(),
    stopsLeft > 0 && !isLastStop && t(stopsLeft == 1 ? '1 stop more' : '{n} stops more', { n: stopsLeft }),
    ride.isUnderground && t('Underground'),
  ];
  return {
    caption: here ? t('Now at') : wait < 45 ? t('Next stop') : t('Next stop, {time}', { time: countdown(wait) }),
    title: badge(leg.line, 'large') + esc(stationName(stop.station)),
    text: isLastStop && !nextLeg ? getOffHere(egress) : details.filter(Boolean).join(' · '),
    side: rideControls(ride),
  };
};

const STAGES = { in: walkingIn, go: onTrain, change: changing, out: arrived };
export const rideHtml = () => {
  const { ride } = state,
    now = ride.now ?? ride.trip.legs[ride.legIndex].dep,
    { caption, title, text, note, side, extra = '' } = STAGES[ride.stage](ride, now);
  return (
    `<div class="ride-main at-${ride.stage}"><div class="ride-text"><small>${caption}</small><h2>${title}</h2>` +
    `${text ? `<p>${text}</p>` : ''}${note ? `<p class="gate-note">${note}</p>` : ''}</div>${side}</div>${extra}` +
    stopsLine(ride, now)
  );
};

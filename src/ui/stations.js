import { network, planner, stations, scene, state } from '../state.js';
import { t, tn, stationName } from '../i18n/index.js';
import { esc } from './base.js';
import { icons } from './icons.js';
import { clock, duration, countdown, badge, badges, lineColour, lineName } from './format.js';
import { exitList } from './exits.js';
import { cityTime } from './when.js';

const NAME_LENGTH = 60, // enough results to find every station among the places
  SOON = 5400, // seconds
  SHORT_TRIP_SOON = 2700;

export const pageHead = (title, sub = '') =>
  `<div class="page-head"><button data-action="back" aria-label="${t('Back')}">${icons.back}</button><div>${title}${sub}</div></div>`;

const lineHtml = ([id, line]) => {
  const isOpen = state.lineId == id,
    stops = line.st.map((i) => stations[i]),
    ends = t('{a} to {b}', { a: esc(stationName(stops[0])), b: esc(stationName(stops.at(-1))) });
  const stopHtml = (station) => {
    const others = station.lines.filter((other) => other != id);
    return `<li><button data-station="${station.i}"><span>${esc(stationName(station))}</span>${others.length ? badges(others) : ''}</button></li>`;
  };
  return (
    `<div class="line-stations" style="--colour:${line.c}"><button class="line-head" data-line="${id}" aria-expanded="${isOpen}">${badge(id, 'large')}` +
    `<span><b>${lineName(id)}</b><small>${ends}, ${tn('{n} station', '{n} stations', stops.length)}</small></span>${icons.down}</button>` +
    `${isOpen ? `<ol>${stops.map(stopHtml).join('')}</ol>` : ''}</div>`
  );
};
const nextLineHtml = () => {
  const index = network.fut.findIndex((line) => line.k == 'BLUE');
  if (index < 0) return '';
  const text = t('Not open yet, first part planned for {year}', { year: network.fut[index].year });
  return (
    `<div class="line-stations"><button class="line-head planned" data-future="${index}">${badge('BLUE', 'large')}` +
    `<span><b>${lineName('BLUE')}</b><small>${text}</small></span>${icons.chev}</button></div>`
  );
};
const stationRow = ({ station }) => {
  const name = stationName(station),
    otherName = name == station.name ? station.kn : station.name;
  return (
    `<button class="row" data-station="${station.i}">${badges(station.lines)}` +
    `<span><b>${esc(name)}</b><small>${esc(otherName)}</small></span></button>`
  );
};
export const stationRows = (query) => {
  const text = query.trim();
  if (!text) return Object.entries(network.lines).map(lineHtml).join('') + nextLineHtml();
  const found = planner.search(text, NAME_LENGTH).filter((entry) => entry.kind == 'station');
  if (!found.length) return `<p class="note">${t('No station called “{q}”.', { q: esc(text) })}</p>`;
  return found.slice(0, 9).map(stationRow).join('');
};
export const stationListHtml = () => {
  const typing = 'autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"';
  return (
    `<h2>${t('Stations')}</h2><div class="field" data-peek><label for="station-search">${t('Find')}</label>` +
    `<input id="station-search" ${typing} placeholder="${t('Station name')}"></div><div id="station-list">${stationRows(state.query)}</div>`
  );
};

const nextTrains = (departures, time) => {
  const soon = departures
    .map((departure) => departure - time)
    .filter((wait) => wait < SOON)
    .slice(0, 3);
  if (!soon.length) return clock(departures[0]);
  if (soon.length == 1) return countdown(soon[0]);
  return t('{n} min', { n: soon.map((wait) => (wait < 45 ? t('now') : Math.max(1, Math.floor(wait / 60)))).join(', ') });
};
const directionHtml = ({ line, to, platform, departures, last, short }, time) => {
  const shortTrips = short
    .filter((trip) => trip.departures[0] - time < SHORT_TRIP_SOON)
    .slice(0, 2)
    .map((trip) => {
      const otherPlatform = trip.platform == platform ? '' : ', ' + t('platform {a}', { a: esc(trip.platform) }),
        text = t('Only to {place}', { place: esc(stationName(trip.to)) }) + otherPlatform;
      return `<small class="digits short-trains"><span>${text}</span><span>${nextTrains(trip.departures, time)}</span></small>`;
    });
  return (
    `<div class="board-row">${badge(line)}<b>${esc(stationName(to))}</b><b class="digits">${nextTrains(departures, time)}</b>` +
    `<small class="digits">${t('Platform {a}, last train {time}', { a: esc(platform), time: clock(last) })}</small>` +
    `${shortTrips.join('')}</div>`
  );
};
const noMoreTrains = (index, day) => {
  const [first] = planner.departuresFrom(index, day + 1, 0);
  if (!first) return '';
  return `<p class="note">${t('No more trains today. The first one tomorrow is at {time}.', { time: clock(first.dep) })}</p>`;
};
const stationHead = (station) => {
  const name = stationName(station),
    isEnglish = name == station.name,
    fullName = isEnglish && station.full != station.name ? esc(station.full) + '. ' : '',
    isUnderground = scene ? scene.isUnderground(station.i) : station.underground;
  return pageHead(
    `<h2>${esc(name)}</h2>`,
    `<p class="other-name">${esc(isEnglish ? station.kn : station.name)}</p>` +
      `<p class="quiet">${fullName}${isUnderground ? t('Underground') : t('Elevated')}</p>`,
  );
};
export const boardHtml = () => {
  const station = stations[state.stationIndex],
    { day, t: time } = cityTime(),
    directions = planner.directions(station.i, day, time);
  return (
    stationHead(station) +
    `<div class="buttons" data-peek><button class="btn secondary" data-action="fromHere">${t('From here')}</button>` +
    `<button class="btn" data-action="toHere">${t('To here')}</button></div>` +
    `<div>${directions.map((direction) => directionHtml(direction, time)).join('') || noMoreTrains(station.i, day)}</div>` +
    `<h3>${t('Exits')}</h3>${exitList(station)}`
  );
};

const viewSwitch = (isDriverView) =>
  `<div class="choice" data-peek role="group" aria-label="${t('View')}">` +
  `<button data-cab="0" aria-pressed="${!isDriverView}">${t('Outside')}</button>` +
  `<button data-cab="1" aria-pressed="${isDriverView}">${t('Driver’s view')}</button></div>`;
export const trainHtml = () => {
  const { run, offset } = state.train,
    info = scene.trainInfo(state.train),
    { pattern } = run,
    bold = (station) => `<b>${esc(stationName(station))}</b>`;
  const where = info.at
    ? t('At {place}', { place: bold(info.at) })
    : t('Next: {place} in {time}', {
        place: bold(info.next),
        time: info.eta < 60 ? t('under a minute') : duration(info.eta),
      });
  const stops = pattern.s.slice(info.i, info.i + 7).map((index, n) => {
    const time = clock(run.start - offset + pattern.a[info.i + n]);
    return `<li><button data-station="${index}">${esc(stationName(stations[index]))}</button><span class="digits">${time}</span></li>`;
  });
  return (
    pageHead(
      `<h2>${t('To {place}', { place: esc(stationName(info.to)) })}</h2>`,
      `<p class="line-name">${badge(info.line)}${lineName(info.line)}</p>`,
    ) +
    `<p>${where}${info.isUnderground ? '. ' + t('Underground here.') : ''}</p>${viewSwitch(scene.driverView)}` +
    `<ol class="stops" style="--colour:${lineColour(info.line)}">${stops.join('')}</ol>`
  );
};

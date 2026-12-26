import { CITY } from '../core/city.js';
import { planner, stations, scene, state } from '../state.js';
import { t, signText, placeName } from '../i18n/index.js';
import { esc } from './base.js';
import { icons } from './icons.js';
import { commaList, exitBadge } from './format.js';

const FIRST_TRAINS = 4 * 3600,
  LATE_EVENING = 22 * 3600; // from then on some stations keep only one gate open

const sideName = (direction) =>
  ({
    north: t('north side'),
    'north-east': t('north-east side'),
    east: t('east side'),
    'south-east': t('south-east side'),
    south: t('south side'),
    'south-west': t('south-west side'),
    west: t('west side'),
    'north-west': t('north-west side'),
  })[direction];
export const sideOf = (from, to) => sideName(planner.compass(from.x, from.z, to.x, to.z));
const compassSide = (exit) => sideOf(stations[exit.station], exit),
  signSide = (exit) => (exit.side ? t('{x} side', { x: esc(signText(exit.side)) }) : ''),
  bridgeRoad = (exit) => exit.bridge?.road && { road: esc(placeName(exit.bridge.road)) },
  lowerFirst = (text) => text.charAt(0).toLowerCase() + text.slice(1);

export const exitName = (exit, isEntrance) => {
  if (exit.letter) return t(isEntrance ? 'Entrance {l}' : 'Exit {l}', { l: esc(exit.letter) });
  if (bridgeRoad(exit)) return isEntrance ? t('Foot bridge over {road}', bridgeRoad(exit)) : t('Exit by foot bridge');
  if (exit.bridge?.only == 'lift') return t('Lift on the {side}', { side: compassSide(exit) });
  return t(isEntrance ? 'Entrance on the {side}' : 'Exit on the {side}', { side: signSide(exit) || compassSide(exit) });
};
const routeToStreet = (exit, isEntrance) => {
  const road = bridgeRoad(exit);
  if (road && isEntrance) return exit.letter ? t('Foot bridge over {road}', road) : '';
  if (road && exit.bridge.across) return t(exit.letter ? 'Across {road}, by foot bridge' : 'Across {road}', road);
  if (road) return t(exit.letter ? 'Foot bridge, stairs on the station side' : 'Stairs on the station side');
  if (exit.bridge?.long) return t('By foot bridge');
  return exit.letter && !exit.side ? t('On the {side}', { side: compassSide(exit) }) : '';
};
export const exitSide = (exit, isEntrance, midSentence) => {
  const sign = exit.letter || bridgeRoad(exit) ? signSide(exit) : '',
    route = routeToStreet(exit, isEntrance);
  if (sign) return route ? `${sign}, ${lowerFirst(route)}` : sign;
  return midSentence ? lowerFirst(route) : route;
};

export const gateNote = (exit, station, time) => {
  if (exit?.shut) return t('This gate may be shut.');
  const mayClose = exit && (time >= LATE_EVENING || time < FIRST_TRAINS) && planner.exitGroups(station.i).length > 1;
  return mayClose ? t('After 10 pm this gate may be shut.') : '';
};
export const noExitNote = (station, place, leaving) => {
  const advice = place && t(leaving ? 'Leave on the {side}.' : 'Enter on the {side}.', { side: sideOf(station, place) });
  return `<p class="note">${t('The exits of this new station aren’t on the map yet.')}${advice ? ' ' + advice : ''}</p>`;
};

const liftMark = (exits) =>
  exits.some((exit) => exit.hasLift) ? `<span class="step-free" title="${t('Wheelchair access')}">${icons.acc}</span>` : '';
const smallText = (...parts) => (parts.some(Boolean) ? `<small>${parts.filter(Boolean).join('. ')}</small>` : '');

export const exitRow = (exit, isEntrance) => {
  const name = `<b>${exitName(exit, isEntrance)}</b>${liftMark([exit])}${smallText(exitSide(exit, isEntrance))}`;
  return `<button class="tile" data-exit="${exit.key}">${exitBadge(exit)}<span>${name}</span>${scene ? icons.chev : ''}</button>`;
};

const nearbyPlaces = (exits) => {
  const names = exits
    .flatMap((exit) => planner.placesNearExit(exit.key, 3))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 2)
    .map((place) => esc(placeName(place.name)));
  return names.length && t('Near {x}', { x: names.join(', ') });
};
const exitButton = (exit, className, html) => {
  const label = commaList(exitName(exit), exitSide(exit, false, true));
  return `<button class="${className}" data-exit="${exit.key}" aria-pressed="${state.exitKey == exit.key}" aria-label="${label}">${html}</button>`;
};
const letterButton = (exit) => exitButton(exit, 'letter-box', exit.letter ? esc(exit.letter) : icons.out);

// stairs on both sides of a road: two places to pick in one row
const hasBothSides = ({ ends }) => ends.length > 1 && ends.some((exit) => exit.bridge?.across);
const bothSidesRow = ({ ends }) => {
  const [first, second] = ends,
    sameSign = first.side == second.side,
    title = (sameSign && signSide(first)) || t('Foot bridge over {road}', bridgeRoad(first));
  const sideButton = (exit) => {
    const place = exit.bridge.across ? t('Across {road}', bridgeRoad(exit)) : t('Station side'),
      details = smallText(!sameSign && signSide(exit), exit.shut && t('May be shut'), nearbyPlaces([exit]));
    return exitButton(exit, 'bridge-end', `<span>${place}${details}</span>${liftMark([exit])}`);
  };
  return `<div class="exit-row bridge" data-exit="${first.key}">${letterButton(first)}<span><b>${title}</b>${ends.map(sideButton).join('')}</span></div>`;
};
const exitsRow = ({ exits, ends }) => {
  const [first] = exits,
    name = first.letter ? signSide(first) : exitName(first),
    route = routeToStreet(first),
    letters = exits.map(letterButton).join(''),
    details = smallText(name && route, exits.some((exit) => exit.shut) && t('May be shut'), nearbyPlaces(ends));
  return (
    `<div class="exit-row" data-exit="${first.key}">${exits.length > 3 ? `<i class="letters">${letters}</i>` : letters}` +
    `<span><b>${name || route}</b>${details}</span>${liftMark(exits)}</div>`
  );
};
export function exitList(station) {
  const rows = [];
  for (const group of planner.exitGroups(station.i)) {
    const { tracksSide, ends } = group,
      [first] = ends;
    if (hasBothSides(group)) {
      rows.push({ html: bothSidesRow(group) });
      continue;
    }
    // exits on one side of the tracks whose signs say the same share a row
    const row = first.side && rows.find((other) => other.side == first.side && other.tracksSide == tracksSide);
    if (row) {
      row.exits.push(first);
      row.ends.push(...ends);
    } else rows.push({ side: first.side, tracksSide, exits: [first], ends: [...ends] });
  }
  if (!rows.length) return noExitNote(station);
  return `<div class="exit-list">${rows.map((row) => row.html || exitsRow(row)).join('')}</div>`;
}

const latLon = ({ x, z }) =>
  encodeURIComponent(`${(CITY.lat - z / CITY.metresPerLat).toFixed(5)},${(CITY.lon + x / CITY.metresPerLon).toFixed(5)}`);
export const googleMapsLink = (from, to, mode) => {
  const url = `https://www.google.com/maps/dir/?api=1&origin=${latLon(from)}&destination=${latLon(to)}&travelmode=${mode}`;
  return `<a class="maps-link" target="_blank" rel="noopener" href="${url}">${icons.web}${t('Open in Google Maps')}</a>`;
};
export const accessMapsLink = (connection, place, leaving) => {
  const gate = planner.exit(connection.exit) || connection.station,
    [from, to] = leaving ? [gate, place] : [place, gate];
  return googleMapsLink(from, to, { walk: 'walking', bus: 'transit', auto: 'driving' }[connection.mode]);
};

import { network, planner, stations, scene, state } from '../state.js';
import { $, esc, isPhone, safeInset } from './base.js';
import { t, stationName } from '../i18n/index.js';
import { currentTrip, tripEnds, endName } from './trip.js';
import { panelBox } from './sheet.js';
import { mapRoom } from './look.js';

const INK = '#15181d',
  MIDDLE = { x: 70, z: 2676 }, // of the district
  NAMED = ['KGWA', 'WHTM', 'CLGA', 'BIET', 'GTGR', 'BMSD', 'RVR'],
  NAMED_WHEN_LARGE = ['KGWA', 'WHTM', 'CLGA', 'BIET', 'APTS', 'BMSD', 'GTGR', 'MAGR', 'ETCT', 'YPM', 'RVR'];

/** scale: metres a pixel. networkOnly: the lines fill the map, otherwise the whole district. box: middle x, z, width, height */
export const flatMap = { scale: 1, networkOnly: false, box: [0, 0, 1, 1] };

const pointList = (path) => Array.from({ length: path.length / 2 }, (_, i) => `${path[i * 2]},${path[i * 2 + 1]}`).join(' ');
const polyline = (points, attributes) =>
  `<polyline points="${points}" fill="none" stroke-linejoin="round" stroke-linecap="round" ${attributes}/>`;
const circle = (x, z, radius, attributes) => `<circle cx="${x}" cy="${z}" r="${radius}" ${attributes}/>`;
const label = (text, x, z, anchor, className = '') => {
  const { scale } = flatMap,
    style = `font-size:${scale * 13}px;stroke-width:${scale * 3.5}px`;
  return `<text class="${className}" x="${x}" y="${z}" text-anchor="${anchor}" style="${style}">${esc(text)}</text>`;
};

const directionNames = (left, right, top, bottom) => {
  const { scale } = flatMap,
    { x, z } = MIDDLE,
    down = scale * 4,
    name = (text, atX, atZ, anchor = 'middle') => label(text, atX, atZ, anchor, 'direction');
  return (
    name(t('North'), x, top - 1500 + down) +
    name(t('South'), x, bottom + 2300 + down) +
    (isPhone()
      ? name(t('East'), right + scale * 2, z, 'end') + name(t('West'), left - scale * 2, z, 'start')
      : name(t('East'), right + 3400, z + down) + name(t('West'), left - 3400, z + down))
  );
};
const stationMark = ({ x, z, lines }) => {
  const { scale } = flatMap,
    isInterchange = lines.length > 1,
    ring = isInterchange ? INK : network.lines[lines[0]].c;
  return circle(x, z, scale * (isInterchange ? 6 : 3), `fill="#fff" stroke="${ring}" stroke-width="${scale * 1.6}"`);
};
const stationLabel = (station, rightEdge) => {
  const { scale } = flatMap,
    name = stationName(station),
    isTight = station.x + scale * (18 + name.length * 7.5) > rightEdge, // no room to the right of it
    [dx, dz, anchor] = isTight ? [6, 20, 'end'] : [10, 4, 'start'];
  return `<g data-name-of="${station.i}">${label(name, station.x + scale * dx, station.z + scale * dz, anchor)}</g>`;
};

const placeMap = (map) => {
  const size = { left: '', top: '', width: '', height: '' };
  if (isPhone()) size.height = `${panelBox().top - 72 - safeInset('top')}px`;
  else if (innerHeight > innerWidth) {
    const { left, right, top, bottom } = mapRoom(0, 20);
    Object.assign(size, { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` });
  }
  Object.assign(map.style, size);
};
/** The map under the 3D city while that loads, and in place of it where 3D cannot run */
export function drawFlatMap(networkOnly = flatMap.networkOnly) {
  const { district, lines } = network,
    map = $('flat-map'),
    xs = networkOnly ? stations.map(({ x }) => x) : district.filter((_, i) => i % 2 == 0),
    zs = networkOnly ? stations.map(({ z }) => z) : district.filter((_, i) => i % 2),
    margin = networkOnly ? 2600 : 3400;
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)],
    x0 = left - margin,
    z0 = top - margin,
    width = right + margin * (networkOnly ? 2 : 1) - x0,
    height = bottom + margin - z0;
  placeMap(map);
  const box = map.getBoundingClientRect(),
    scale = Math.max(width / box.width, height / box.height);
  Object.assign(flatMap, { scale, networkOnly, box: [x0 + width / 2, z0 + height / 2, width, height] });

  const named = (isPhone() || !networkOnly ? NAMED : NAMED_WHEN_LARGE).map((id) => planner.byId[id]),
    lineHtml = ({ path, c }) =>
      `<polyline points="${pointList(path)}" fill="none" stroke="${c}" stroke-width="${scale * 5}" stroke-linejoin="round" class="line"/>`;
  map.setAttribute('viewBox', `${x0} ${z0} ${width} ${height}`);
  map.innerHTML = [
    `<polygon points="${pointList(district)}" class="area" stroke-width="${scale * 1.6}"/>`,
    networkOnly ? '' : directionNames(left, right, top, bottom),
    ...Object.values(lines).map(lineHtml),
    '<g id="flat-route"></g>', // the route
    ...stations.map(stationMark),
    '<g id="flat-trains"></g>', // trains
    '<g id="flat-ends"></g>', // start and destination
    ...named.map((station) => stationLabel(station, x0 + width)),
    ...stations.map(({ i, x, z }) => circle(x, z, scale * 11, `data-station="${i}" fill="#0000"`)),
  ].join('');
}

const routeLine = (leg) => {
  const { path, c } = network.lines[leg.line];
  const closestPoint = ({ x, z }) => {
    let closest = 0,
      least = Infinity;
    for (let i = 0; i < path.length; i += 2) {
      const distance = (path[i] - x) ** 2 + (path[i + 1] - z) ** 2;
      if (distance < least) [closest, least] = [i, distance];
    }
    return closest;
  };
  const [first, last] = [closestPoint(leg.from), closestPoint(leg.to)].sort((a, b) => a - b);
  return polyline(pointList(path.slice(first, last + 2)), `stroke="${c}" stroke-width="${flatMap.scale * 9}"`);
};
const accessLines = (connection, end) => {
  const { scale } = flatMap;
  return planner.pathOf(connection, end).map(({ mode, points }) => {
    const attributes =
      mode == 'walk'
        ? `stroke="${INK}" stroke-width="${scale * 3}" stroke-dasharray="0 ${scale * 5}"`
        : `stroke="#2f7df6" stroke-width="${scale * 5}"`;
    return polyline(points.map(([x, z]) => `${x},${z}`).join(' '), attributes);
  });
};
const futureLine = ({ path, c }) => {
  const { scale } = flatMap;
  return polyline(pointList(path), `stroke="${c}" stroke-width="${scale * 5}"`);
};
const placeMark = (place, _, all) => {
  const { scale } = flatMap,
    isLower = all.length > 1 && place.z == Math.max(...all.map(({ z }) => z)),
    y = place.z + scale * (isLower ? 23 : -12),
    style = `font-size:${scale * 14}px;stroke-width:${scale * 5}px`;
  return (
    circle(place.x, place.z, scale * 6, `fill="#d93a3a" stroke="#fff" stroke-width="${scale * 2}"`) +
    `<text x="${place.x}" y="${y}" text-anchor="middle" style="${style}">${esc(endName(place))}</text>`
  );
};
// station names step aside for the two places, and for one another
const hideCrowdedNames = () => {
  const boxOf = (element) => {
      const { x, y, width, height } = element.getBBox();
      return { left: x, right: x + width, top: y, bottom: y + height };
    },
    overlap = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top,
    taken = [...$('flat-ends').children].map(boxOf);
  for (const name of $('flat-map').querySelectorAll('[data-name-of]')) {
    name.style.display = '';
    const box = boxOf(name);
    if (taken.some((other) => overlap(box, other))) name.style.display = 'none';
    else taken.push(box);
  }
};
const shownFutureLines = () => {
  if (state.view == 'line') return [network.fut[state.futureIndex]];
  return state.view == 'future' ? network.fut.filter((line) => line.year <= state.futureYear) : [];
};
export function drawFlatRoute() {
  const layer = $('flat-route');
  if (!layer || scene) return;
  const { scale } = flatMap,
    { view, result, direct, from, to } = state,
    isTrip = view == 'trip',
    trip = isTrip && currentTrip(),
    station = view == 'station' && stations[state.stationIndex],
    places = isTrip && (result || direct) ? [from, to].filter((end) => end.isPlace) : [];
  for (const line of $('flat-map').querySelectorAll('.line')) line.setAttribute('opacity', trip ? 0.25 : 1);
  $('flat-ends').innerHTML = places.map(placeMark).join('');
  hideCrowdedNames();
  const [access, egress] = isTrip && result ? tripEnds() : [];
  layer.innerHTML = [
    station ? circle(station.x, station.z, scale * 11, `fill="none" stroke="${INK}" stroke-width="${scale * 3}"`) : '',
    ...shownFutureLines().map(futureLine),
    ...(trip ? trip.legs.map(routeLine) : []),
    ...(access ? [...accessLines(access, from), ...accessLines(egress, to)] : []),
  ].join('');
}

export function drawFlatTrains({ day, t: time }) {
  const layer = $('flat-trains');
  if (!layer || scene) return;
  if (state.view == 'future' || state.view == 'line') return void (layer.innerHTML = '');
  const { scale } = flatMap;
  const trainHtml = ({ run, offset }) => {
    const { pattern, start, line } = run,
      { s: stops, a: arrivals, d: departures } = pattern,
      elapsed = time + offset - start;
    let i = 0;
    while (i < stops.length - 2 && departures[i + 1] <= elapsed) i++;
    const progress = Math.max(0, Math.min(1, (elapsed - departures[i]) / (arrivals[i + 1] - departures[i]))),
      from = stations[stops[i]],
      to = stations[stops[i + 1]],
      x = from.x + (to.x - from.x) * progress,
      z = from.z + (to.z - from.z) * progress;
    return circle(x, z, scale * 4.5, `fill="${network.lines[line].c}" stroke="#fff" stroke-width="${scale * 2}"`);
  };
  layer.innerHTML = planner.running(day, time).map(trainHtml).join('');
}

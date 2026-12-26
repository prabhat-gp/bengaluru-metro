import { CITY } from '../../core/city.js';
import { clamp } from '../../engine/math.js';
import { makeSigns, overlap } from './signs.js';

const FONTS = {
    station: '600 15px',
    big: '700 14.5px',
    area: '600 12px',
    water: '600 12px',
    green: '600 12px',
    sight: '700 12px',
    direction: '700 12px',
  },
  FAMILIES = '"Anek Latin Variable","Anek Kannada Variable","Anek Devanagari Variable",sans-serif',
  WELL_KNOWN = CITY.metro.wellKnown,
  MIDDLE = CITY.metro.middle, // of the district
  MOST_AREAS = 34,
  // Names of areas, lakes and sights: from which distance to which one they show, for sizes 1 to 3
  REACH = {
    area: [
      [7500, 80000],
      [4200, 27000],
      [1300, 9000],
    ],
    sight: [
      [0, 9000],
      [0, 9000],
      [0, 5200],
    ],
    other: [
      [4000, 80000],
      [1500, 30000],
      [900, 9000],
    ],
  },
  OWN_LOOK = ['water', 'green', 'sight']; // other places look like an area

// Where a name can stand: right of its dot, left, above, below
const BESIDE_DOT = [
    ({ height }, gap) => [gap, -height / 2],
    ({ width, height }, gap) => [-gap - width, -height / 2],
    ({ width, height }, gap) => [-width / 2, -gap - height + 2],
    ({ width }, gap) => [-width / 2, gap - 2],
  ],
  ON_PLACE = ({ width, height }) => [-width / 2, -height / 2];

/** Names on the map: stations, areas, lakes and parks, which way is north. rank decides who comes first where there is not room for all */
export function makeLabels(world, labelBox) {
  const { network, planner, data, camera, view, rig, shown, on, screen, toScreen } = world,
    { platforms, district, plannedTracks, isFutureShown, isLeftOutOfPlan, shownPlace, shownPlannedPlace } = world,
    signs = makeSigns(world, labelBox),
    pen = document.createElement('canvas').getContext('2d'),
    names = [];
  let arrangedAt = 0,
    words = {
      station: ({ name }) => name,
      place: (name) => name,
      futureStation: (name) => name,
      side: (name) => name,
      yourTrain: () => 'Your train',
    };

  const addName = (name) => names.push({ y: 0, className: 'station', ...name, side: 0, isShown: false, element: null });
  const addStation = (station) => {
    const { x, y, z } = platforms[station.i].reduce((a, b) => (a.y > b.y ? a : b)),
      isInterchange = station.lines.length > 1,
      isEnd = station.lines.some((line) => [network.lines[line].st[0], network.lines[line].st.at(-1)].includes(station.i));
    addName({
      station,
      text: () => words.station(station),
      x,
      y: Math.max(y, 0) + 6,
      z,
      rank: isInterchange ? 4 : isEnd ? 3 : WELL_KNOWN.includes(station.id) ? 2 : 1,
      className: isInterchange ? 'big' : 'station',
    });
  };
  // just outside the edge of the district
  const addSides = () => {
    const xs = district.map(([x]) => x),
      zs = district.map(([, z]) => z),
      places = [
        ['North', MIDDLE.x, Math.min(...zs) - 1500],
        ['South', MIDDLE.x, Math.max(...zs) + 2300],
        ['East', Math.max(...xs) + 3400, MIDDLE.z],
        ['West', Math.min(...xs) - 3400, MIDDLE.z],
      ];
    for (const [side, x, z] of places)
      addName({ text: () => words.side(side), x, z, rank: 8, className: 'direction', isSide: true, isOnPlace: true });
  };
  const addFutureStations = ({ st: stations }, futureLine) =>
    stations.forEach((station, i) => {
      const [name, x, z] = station,
        isEnd = i == 0 || i == stations.length - 1;
      addName({
        futureLine,
        futureStation: i,
        isKey: plannedTracks[futureLine].stops[i].isKey,
        text: () => words.futureStation(name),
        x,
        y: 14,
        z,
        rank: isEnd || name == 'Airport' ? 3 : 1,
      });
    });
  const onlyLetters = (text) => text.toLowerCase().replace(/[^a-z]/g, '');
  const addPlace = (place) => {
    const [name, , , x, z, size, kind] = place,
      isNamedByStation = ({ name: other, x: sx, z: sz }) =>
        Math.hypot(sx - x, sz - z) < 5000 && onlyLetters(other) == onlyLetters(name);
    if (kind == 'area' && planner.stations.some(isNamedByStation)) return;
    addName({
      text: () => words.place(name),
      x,
      z,
      rank: 0.9 - size * 0.2 + (kind == 'area' ? 0 : 0.05),
      className: OWN_LOOK.includes(kind) ? kind : 'area',
      reach: (REACH[kind] ?? REACH.other)[size - 1],
      isOnPlace: true,
    });
  };

  const measure = (name) => {
    name.shownText = name.text();
    pen.font = `${FONTS[name.className]} ${FAMILIES}`;
    name.width = pen.measureText(name.shownText).width + 4;
    name.height = name.className == 'big' ? 20 : 17;
    if (name.element) name.element.textContent = name.shownText;
  };
  /** Other words for the same names, after the language was changed or a font arrived */
  const rename = (newWords) => {
    words = { ...words, ...newWords };
    names.forEach(measure);
    signs.rename();
    arrangedAt = 0;
  };
  planner.stations.forEach(addStation);
  addSides();
  network.fut.forEach(addFutureStations);
  data.names.forEach(addPlace);
  names.forEach(measure);

  const project = (name, isBelow) => {
    name.isOnScreen = false;
    const { reach, futureLine } = name,
      isOut =
        isBelow ||
        (reach && (view.d < reach[0] || view.d > reach[1])) ||
        (futureLine !== undefined && !isFutureShown(futureLine)) ||
        (name.isSide && view.d < 24000);
    if (isOut) return;
    const isPlanned = futureLine !== undefined,
      [x, z] = name.station
        ? shownPlace(name.station.i)
        : isPlanned
          ? shownPlannedPlace(futureLine, name.futureStation)
          : [name.x, name.z],
      at = toScreen(x, name.y, z);
    name.isOnScreen = at.isAhead && Math.abs(at.across) < 1.02 && Math.abs(at.up) < 1.02;
    name.screenX = at.x;
    name.screenY = at.y;
  };
  // how much a name matters now, or null when it is not to show
  const weightOf = (name) => {
    if (name.isSide) return name.rank;
    const { rank, station, reach } = name,
      away = Math.hypot(name.x - camera.position.x, name.z - camera.position.z);
    if (reach) return away < view.d * 1.9 ? rank : null;
    if (name.futureLine !== undefined && name.futureLine === shown.futureLine) return rank + 4;
    if (isLeftOutOfPlan(station ? rank > 2 : name.isKey)) return null;
    const isMarked = Boolean(station) && shown.marked.has(station.i),
      isListed = Boolean(station) && shown.only !== null;
    if (isListed && !shown.only.has(station.i)) return null;
    if (isMarked || isListed) {
      if (away >= Math.max(5000, view.d * 2.6)) return null;
      if (isMarked && (view.d > 2000 || away < 5000)) return 9;
      return isListed ? rank + 4 : rank;
    }
    const isClose = view.d < 19000 || rank > 2 || (Boolean(station) && rank > 1 && view.d < 34000);
    return isClose && away < Math.max(4200, view.d * 2.4) ? rank : null;
  };
  // looks for room beside its dot, or on its place
  const findRoom = (name, taken) => {
    const { screenX, screenY, width, height, isOnPlace, isSide, weight } = name,
      gap = weight > 8.5 ? 15 : name.className == 'big' ? 13 : 10;
    for (const side of isOnPlace ? [0] : [name.side, 0, 1, 2, 3]) {
      const [dx, dy] = (isOnPlace ? ON_PLACE : BESIDE_DOT[side])(name, gap),
        box = [screenX + dx - 5, screenY + dy - 2, screenX + dx + width + 5, screenY + dy + height + 2];
      if (isSide) {
        box[0] = clamp(box[0], 8, screen.width - width - 16);
        box[2] = box[0] + width + 10;
      }
      if (box[0] < 2 || box[2] > screen.width - 2 || taken.some((other) => overlap(other, box)) || on.avoid?.(box)) continue;
      taken.push(box);
      if (!isOnPlace) taken.push([screenX - 7, screenY - 7, screenX + 7, screenY + 7]); // nothing over its dot
      return { side, dx: box[0] + 5 - screenX, dy };
    }
    return null;
  };
  const arrange = () => {
    const taken = signs.boxes(),
      candidates = [];
    for (const name of names) {
      name.hasRoom = false;
      name.weight = name.isOnScreen ? weightOf(name) : null;
      if (name.weight !== null) candidates.push(name);
    }
    candidates.sort((a, b) => b.weight - a.weight || b.isShown - a.isShown || a.screenY - b.screenY);
    let areas = 0;
    for (const name of candidates) {
      if (name.reach && ++areas > MOST_AREAS) continue;
      const room = findRoom(name, taken);
      if (room) Object.assign(name, room, { hasRoom: true });
    }
  };
  const drawName = (name) => {
    const isVisible = Boolean(name.hasRoom && name.isOnScreen);
    if (isVisible && !name.element) {
      name.element = document.createElement('span');
      name.element.className = 'map-label ' + name.className;
      name.element.textContent = name.shownText;
      labelBox.append(name.element);
    }
    if (isVisible != name.isShown) {
      name.isShown = isVisible;
      name.element.style.display = isVisible ? '' : 'none';
    }
    if (isVisible)
      name.element.style.transform = `translate(${(name.screenX + name.dx).toFixed(1)}px,${(name.screenY + name.dy).toFixed(1)}px)`;
  };
  const draw = (now, isBelow) => {
    const isTime = now - arrangedAt > (rig.flight ? 70 : 160); // more often while the camera moves, or names run into each other
    if (isTime) arrangedAt = now;
    for (const name of names) project(name, isBelow);
    signs.draw(isTime, isBelow, words.yourTrain());
    if (isTime) arrange();
    names.forEach(drawName);
  };

  /** Whether a finger at x, y touches the words of a name */
  const isTouched = ({ isShown, screenX, screenY, dx, dy, width, height }, x, y) =>
    isShown && x > screenX + dx - 6 && x < screenX + dx + width + 6 && y > screenY + dy - 4 && y < screenY + dy + height + 4;
  const setTags = (tags) => {
    signs.setTags(tags);
    arrangedAt = 0;
  };
  return { draw, names, isTouched, setTags, showMe: signs.showMe, rename };
}

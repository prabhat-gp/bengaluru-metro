import { network, planner, stations, scene, state } from '../state.js';
import { t } from '../i18n/index.js';
import { esc, isPhone, isSideways, reducedMotion, safeInset } from './base.js';
import { icons } from './icons.js';
import { badge } from './format.js';
import { currentTrip, tripEnds, routeLegs, endName } from './trip.js';
import { rideBarTop, panelBox } from './sheet.js';

// A view of the city: x, z the point to look at, y its height, d the distance, p the tilt and a the direction, in radians
const fly = (view, ms) => scene.goTo(view, reducedMotion ? 1 : ms);
const flyTo = (points, { min, tilt, direction = 0, room = mapRoom() }, ms) =>
  fly(scene.frame(points, { p: tilt, a: direction, min, free: room }), ms);

/** The part of the screen that is free for the map. sides, above, below: room to leave for signs */
export const mapRoom = (sides = 0, above = 0, below = 0) => {
  const panel = panelBox(),
    rideBar = rideBarTop(),
    panelRight = panel.width ? panel.right : 0,
    margin = sides * 0.6,
    zoomButtons = sides > 50 ? 10 : 0;
  if (isPhone())
    return {
      left: 12 + margin,
      right: innerWidth - 12 - margin - zoomButtons,
      top: 58 + above + safeInset('top'),
      bottom: Math.max(170, (rideBar ?? innerHeight - panel.height) - 16 - below),
    };
  if (isSideways()) {
    const rideButton = state.view == 'trip' ? 42 : 0;
    return {
      left: panelRight + 16 + margin,
      right: innerWidth - 16 - margin - zoomButtons - safeInset('right'),
      top: 34 + above * 0.6,
      bottom: (rideBar ?? innerHeight) - 14 - below * 0.6 - rideButton,
    };
  }
  const beside = {
      left: panelRight + 34 + sides,
      right: innerWidth - 92 - sides,
      top: 42 + above,
      bottom: (rideBar ?? innerHeight) - 40 - below,
    },
    under = { ...beside, left: 20 + sides, top: panel.bottom + 24 + above },
    sizeOf = (room) => Math.min(room.right - room.left, room.bottom - room.top);
  // a tablet held upright can have more room below the panel
  const isUpright = panel.width && innerHeight > innerWidth;
  return isUpright && sizeOf(under) > sizeOf(beside) ? under : beside;
};

const exitSign = (exit, isChosen, isEntrance) => {
  const word = t(isEntrance ? 'Entrance' : 'Exit'),
    letter = exit.letter && esc(exit.letter);
  return {
    x: exit.x,
    z: exit.z,
    y: isChosen ? 9 : 6,
    exitKey: exit.key,
    className: isChosen ? 'chosen' : 'small',
    maxDistance: isChosen ? Infinity : 2600,
    html: isChosen ? word + (letter ? `<b>${letter}</b>` : '') : `<b>${letter || icons.out}</b>`,
  };
};
const middleOfLongestPart = (path) => {
  let longest = 0,
    middle = path[0];
  for (let i = 1; i < path.length; i++) {
    const [[x0, z0], [x1, z1]] = [path[i - 1], path[i]],
      length = Math.hypot(x1 - x0, z1 - z0);
    if (length <= longest) continue;
    longest = length;
    middle = [(x0 + x1) / 2, (z0 + z1) / 2];
  }
  return middle;
};
export const exitTags = (stationIndex, chosenKey) =>
  planner.exitGroups(stationIndex).map(({ ends }) => {
    const chosen = ends.find((exit) => exit.key == chosenKey),
      across = ends.length > 1 && ends.find((exit) => exit.bridge?.across);
    if (chosen || !across) return exitSign(chosen || ends[0], Boolean(chosen));
    // stairs on both sides of a road: one sign, on the foot bridge
    const [x, z] = middleOfLongestPart(across.bridge.path);
    return { ...exitSign(ends[0], false), x, z, y: scene.bridgeHeight(stationIndex) + 4 };
  });
const placePin = ({ x, z }, name, below) => {
  const text = name.length > 30 ? name.slice(0, 28) + '…' : name;
  return { x, z, y: 0, className: 'pin', below, html: icons.pin + esc(text) };
};
const busStopSigns = (which, nameBelow) => {
  const { connection, place } = tripSide(which);
  if (connection.mode != 'bus') return [];
  const atStation = planner.stationStop(connection.bus),
    atPlace = planner.placeStop(connection.bus),
    [boarding, alighting] = which == 'egress' ? [atStation, atPlace] : [atPlace, atStation],
    metres = Math.hypot(atPlace.x - place.x, atPlace.z - place.z);
  const position = (stop) =>
    stop == atPlace // keeps clear of the name of the place
      ? { x: stop.x, z: stop.z, below: !nameBelow, maxDistance: Math.max(700, Math.min(12000, metres * 14)) }
      : { x: stop.x, z: stop.z, below: stop == boarding, maxDistance: 12000 };
  return [
    { ...position(boarding), className: 'chosen', html: `${t('Bus')}<b>${esc(connection.bus.numbers[0])}</b>` },
    { ...position(alighting), className: 'plain', html: t('Get off') },
  ];
};

const tripSide = (which) => {
  const [access, egress] = tripEnds();
  return which == 'egress' ? { connection: egress, place: state.to } : { connection: access, place: state.from };
};
// the way between a station and the door, in the direction somebody walks
const walkLines = (which) => {
  const { connection, place } = tripSide(which),
    roofOfBridge = scene.bridgeHeight(connection.station.i) + 3.4,
    lines = planner.pathOf(connection, place, roofOfBridge);
  if (which == 'egress') return lines;
  return lines.map((line) => ({ ...line, points: [...line.points].reverse() })).reverse();
};
const pointsOf = (lines) => lines.flatMap((line) => line.points);

// startBelow: the name of the start goes below its place and the other one above. Otherwise both stand away from their stations
const drawTripEnds = (startBelow) => {
  scene.setWalks([...walkLines('access'), ...walkLines('egress')]);
  return ['access', 'egress'].flatMap((which) => {
    const { connection, place } = tripSide(which);
    if (!place.isPlace) return [];
    const below = startBelow ? which == 'access' : connection.station.z < place.z;
    return [placePin(place, endName(place), below), ...busStopSigns(which, below)];
  });
};
const resetMap = () => {
  scene.unfollow();
  scene.cutaway = false;
  scene.showExit(null);
  scene.openRoof(null);
};
export const markTripTrains = () => {
  const legs = state.result?.ways && currentTrip()?.legs;
  scene?.setTripRuns(legs ? legs.map((leg) => leg.run) : null);
};

const lookOnFoot = (ms) => {
  const ends = [state.from, state.to].map((end) => ({
    name: endName(end),
    x: (end.station || end).x,
    z: (end.station || end).z,
  }));
  scene.setRoute(null);
  scene.setMarked([]);
  scene.showOnly([]);
  scene.setWalks(null);
  scene.setTags(ends.map((end, i) => placePin(end, end.name, end.z > ends[1 - i].z)));
  flyTo(
    ends.map((end) => [end.x, end.z]),
    { tilt: 0.8, min: 320, room: mapRoom(90, 50, 40) },
    ms,
  );
};
export const lookTrip = (ms) => {
  if (!scene) return;
  const { result, direct } = state,
    trip = currentTrip();
  resetMap();
  markTripTrains();
  if (result?.alone) {
    scene.setRoute(null);
    scene.setMarked([]);
    return lookWalk(result.isEgress ? 'egress' : 'access', ms);
  }
  if (direct) return lookOnFoot(ms);
  if (!trip) return;
  const stops = trip.legs.flatMap((leg) => leg.stops.map((stop) => stop.station)),
    tags = drawTripEnds();
  scene.setRoute(routeLegs(trip));
  scene.setMarked([trip.legs[0].from.i, ...trip.legs.map((leg) => leg.to.i)]);
  scene.showOnly(stops.map((station) => station.i));
  scene.setTags(tags);
  flyTo(
    [...stops.map((station) => [station.x, station.z]), ...pointsOf(walkLines('access')), ...pointsOf(walkLines('egress'))],
    { tilt: 1.02, min: 2600, room: mapRoom(70, 34, isPhone() ? 6 : 10) },
    ms,
  );
};
/** which: access or egress */
export const lookWalk = (which, ms) => {
  if (!scene || !state.result) return;
  const { connection, place } = tripSide(which),
    { station } = connection,
    exit = planner.exit(connection.exit) || (!place.isPlace && planner.exit(state.exitKey)),
    path = pointsOf(walkLines(which));
  resetMap();
  scene.showOnly([station.i]);
  scene.showExit(exit);
  const tags = drawTripEnds(true);
  if (!place.isPlace) tags.push(...exitTags(station.i, state.exitKey));
  else if (exit) tags.push({ ...exitSign(exit, true, which == 'access'), below: which == 'egress' && path.length > 0 });
  scene.setTags(tags);
  if (!path.length) return exit ? lookExit(exit, station, ms) : lookAllExits(station.i, ms);
  const [first, last] = [path[0], path.at(-1)],
    isLong = Math.hypot(last[0] - first[0], last[1] - first[1]) > 500,
    direction = Math.atan2(first[0] - last[0], first[1] - last[1]);
  flyTo(path, { tilt: isLong ? 0.92 : 0.74, direction, min: 260, room: mapRoom(90, 40, 40) }, ms);
};
const lookLeg = ({ from, to, stops }, ms) => {
  resetMap();
  scene.setWalks(null);
  scene.setTags(null);
  scene.showOnly(stops.map(({ station }) => station.i));
  scene.setMarked([from.i, to.i]);
  const points = stops.map(({ station }) => [station.x, station.z]);
  flyTo(points, { tilt: 0.95, min: 1500, room: mapRoom(70, 34, 20) }, ms);
};
const floorSigns = ({ isUp, middle, from, to }, fromLine, toLine) => {
  const floorSign = (place, line, isUpper) => ({
    ...place,
    className: 'floor',
    givesWay: true,
    html: badge(line) + t(isUpper ? 'Upper floor' : 'Lower floor'),
  });
  return [
    { ...middle, className: 'plain', html: t(isUp ? 'Up 1 floor' : 'Down 1 floor') },
    floorSign(from, fromLine, !isUp),
    floorSign(to, toLine, isUp),
  ];
};
export const lookChange = (previous, next, ms) => {
  const from = { line: previous.line, direction: previous.run.pattern.direction, platform: previous.exitPlatform },
    to = { line: next.line, direction: next.run.pattern.direction, platform: next.platform },
    crossing = scene.crossing(previous.to.i, from, to, next.change);
  scene.unfollow();
  scene.driverView = false;
  scene.showExit(null);
  scene.showOnly([]);
  const { stairs } = crossing;
  scene.setWalks([{ mode: 'cross', points: crossing.path, isHideable: Boolean(stairs) }], stairs?.ends);
  scene.setTags([
    { ...crossing.from, className: 'chosen', html: `${t('Get off')}<b>${esc(from.platform)}</b>` },
    { ...crossing.to, className: 'chosen', html: `${t('Board')}<b>${esc(to.platform)}</b>` },
    ...(stairs ? floorSigns(stairs, previous.line, next.line) : []),
  ]);
  scene.openRoof(crossing.roof);
  const { view } = crossing;
  if (stairs && isPhone()) {
    // a narrow screen needs another middle to show the names of the floors as well
    const [x, y, z] = stairs.middleWithFloors;
    Object.assign(view, { x, y: y - 6, z, d: view.d * 1.45 }); // clear of the buttons at the bottom
  }
  fly(view, ms);
  scene.cutaway = crossing.isUnderground;
};
export const lookStep = (look) => {
  if (!scene || !look) return;
  const { walk, leg, change } = look,
    legs = currentTrip()?.legs;
  if (walk) lookWalk(walk);
  else if (leg !== undefined) lookLeg(legs[leg]);
  else lookChange(legs[change - 1], legs[change]);
};

const topPlatform = (index) => scene.platformsOf(index).reduce((a, b) => (a.y > b.y ? a : b));
// from the sunny side, along the track rather than square on
const sunnyAngle = ({ dirX, dirZ }) => {
  const track = Math.atan2(dirX, dirZ);
  return [0.62, -0.62, Math.PI - 0.62, Math.PI + 0.62]
    .map((turn) => track + turn)
    .sort((a, b) => Math.cos(b - scene.sunDirection) - Math.cos(a - scene.sunDirection))[0];
};
// along the track towards a foot bridge, from the side where the other exits are not
const bridgeAngle = (exit, platform, turn = 0) => {
  const { x, z, dirX, dirZ } = platform,
    { path } = exit.bridge,
    [bridgeX, bridgeZ] = [0, 1].map((axis) => path.reduce((sum, point) => sum + point[axis], 0) / path.length),
    along = Math.sign((bridgeX - x) * dirX + (bridgeZ - z) * dirZ) || 1,
    others = planner.exitsOf(exit.station).filter((other) => !other.bridge),
    balance = others.reduce((sum, other) => sum + Math.sign((other.z - z) * dirX - (other.x - x) * dirZ), 0),
    side = balance < 0 ? -1 : 1,
    cos = Math.cos(turn) * along,
    sin = Math.sin(turn) * side;
  return Math.atan2(dirX * cos - dirZ * sin, dirZ * cos + dirX * sin);
};
const lookAllExits = (index, ms) => {
  const platform = topPlatform(index),
    isUnderground = platform.y < 0,
    view = {
      x: platform.x,
      z: platform.z,
      y: isUnderground ? 0 : platform.y * 0.6,
      d: 300,
      p: isUnderground ? 0.6 : 0.36,
      a: sunnyAngle(platform),
    };
  const signs = exitTags(index).map(({ x, z }) => [x, z]),
    farthest = Math.max(0, ...signs.map(([x, z]) => Math.hypot(x - view.x, z - view.z))),
    bridge = planner.exitsOf(index).find((exit) => exit.bridge?.long),
    fits = farthest < (isPhone() || state.view == 'ride' ? 40 : 88);
  if (!bridge && fits) return fly(view, ms);
  const direction = bridge ? bridgeAngle(bridge, platform, 0.4) : view.a,
    room = mapRoom(60, 70, 30);
  flyTo([...signs, [view.x, view.z]], { tilt: bridge ? 0.6 : 0.5, direction, min: 300, room }, ms);
};
export const lookExit = (exit, station, ms) => {
  if (exit.bridge?.long) {
    const { group } = exit.bridge,
      ends = planner.exitsOf(station.i).filter(({ bridge }) => bridge?.group == group),
      points = [...ends.flatMap(({ bridge }) => bridge.path), [station.x, station.z]],
      direction = bridgeAngle(exit, topPlatform(station.i));
    return flyTo(points, { tilt: 0.66, direction, min: 190, room: mapRoom(80, 60, 30) }, ms);
  }
  const dx = exit.x - station.x,
    dz = exit.z - station.z,
    direction = Math.hypot(dx, dz) > 4 ? Math.atan2(dx, dz) + 0.35 : sunnyAngle(scene.platformsOf(station.i)[0]);
  fly({ x: station.x + dx * 0.8, z: station.z + dz * 0.8, d: 210, p: 0.5, a: direction }, ms);
};
export const lookStation = (index, ms) => {
  scene.unfollow();
  const platform = topPlatform(index);
  if (platform.y > 0) return lookAllExits(index, ms);
  fly({ x: platform.x, z: platform.z, y: -8, d: 330, p: 0.55, a: sunnyAngle(platform) }, ms);
};

export const lookAtCity = (ms) => {
  if (scene) flyTo(scene.district, { tilt: 1.16, room: isPhone() ? mapRoom(8, 14, 6) : mapRoom(40, 26) }, ms);
};
export const lookLine = (ms) => {
  if (!scene) return;
  const line = network.lines[state.lineId];
  scene.unfollow();
  if (!line) {
    scene.setRoute(null);
    scene.showOnly(null);
    scene.setMarked([]);
    return lookAtCity(ms);
  }
  const ends = [line.st[0], line.st.at(-1)];
  scene.setRoute([[state.lineId, ...ends]]);
  scene.showOnly(line.st);
  scene.setMarked([...ends, ...line.st.filter((i) => stations[i].lines.length > 1)]);
  const points = line.st.map((i) => [stations[i].x, stations[i].z]);
  flyTo(points, { tilt: 1.05, min: 9000, room: mapRoom(50, 20) }, ms);
};
export const lookFutureLine = (index, ms) => {
  if (!scene) return;
  const { path } = network.fut[index],
    points = Array.from({ length: path.length / 2 }, (_, i) => [path[i * 2], path[i * 2 + 1]]);
  scene.unfollow();
  flyTo(points, { tilt: 1.02, min: 6000, room: mapRoom(60, 20) }, ms);
};

/** The same view again for a screen of another shape */
export const refit = (ms) => {
  if (!scene || state.activeField) return;
  const { view, openStep, exitKey } = state;
  if (view == 'trip' && openStep === null) lookTrip(ms);
  else if (view == 'stations') lookLine(ms);
  else if (view == 'future') lookAtCity(ms);
  else if (view == 'line') lookFutureLine(state.futureIndex, ms);
  else if (view == 'station' && exitKey === null) lookStation(state.stationIndex, ms);
  else if (view == 'home' && !scene.following) lookAtCity(ms);
};

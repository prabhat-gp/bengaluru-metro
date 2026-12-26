import { clamp } from '../../engine/math.js';
import { CAR } from '../../engine/measures.js';

const MAP_HEIGHT = 12, // metres above the ground, where lines and dots are drawn
  LINE_REACH = 14; // pixels

const distanceToPiece = (x, y, from, to) => {
  const [dx, dy] = [to.x - from.x, to.y - from.y],
    share = clamp(((x - from.x) * dx + (y - from.y) * dy) / (dx * dx + dy * dy || 1));
  return Math.hypot(from.x + dx * share - x, from.y + dy * share - y);
};

/** What is under a finger: { station }, { train: { run, offset } }, { future: index of the line }, or null */
export function makePicking(world, { names, isTouched }) {
  const { network, camera, view, rig, shown, isSmall, toScreen, platforms, drawnTrains, pointAt } = world,
    { isFutureShown, shownPlace } = world;

  const distanceTo = (x, y, place) => (place.isAhead ? Math.hypot(place.x - x, place.y - y) : Infinity);
  const distanceToTrain = (x, y, train) => {
    const middle = distanceTo(x, y, toScreen(train.x, train.y + 2, train.z));
    if (middle == Infinity || view.d >= 4000) return middle;
    const away = Math.hypot(train.x - camera.position.x, train.z - camera.position.z),
      half = CAR * 3 * clamp(away / 1500, 1, 2.6),
      [back, front] = [-half, half].map((metres) => {
        const end = pointAt(train.track, train.along + metres, {});
        return toScreen(end.x, end.y + 2, end.z);
      });
    return back.isAhead && front.isAhead ? distanceToPiece(x, y, back, front) : middle;
  };
  const distanceToLine = (x, y, { path }) => {
    let least = Infinity,
      before = null;
    for (let i = 0; i < path.length; i += 2) {
      const point = toScreen(path[i], MAP_HEIGHT, path[i + 1]);
      if (before?.isAhead && point.isAhead) least = Math.min(least, distanceToPiece(x, y, before, point));
      before = point;
    }
    return least;
  };

  return (x, y) => {
    if (rig.depth > 0.5) return null;
    const isNear = view.d < 1500;
    let found = null,
      least = isSmall ? 30 : 20; // pixels
    const offer = (distance, pick) => {
      if (distance < least) [least, found] = [distance, pick];
    };
    for (const name of names) {
      const { station, futureLine } = name;
      if (futureLine !== undefined && isFutureShown(futureLine))
        offer(isTouched(name, x, y) ? 0 : distanceTo(x, y, toScreen(name.x, MAP_HEIGHT, name.z)), { future: futureLine });
      if (!station || (shown.only && !shown.only.has(station.i) && view.d > 9000)) continue;
      const [atX, atZ] = shownPlace(station.i),
        dot = toScreen(atX, Math.max(platforms[station.i][0].y, 0) + 4, atZ);
      offer(isTouched(name, x, y) ? 0 : distanceTo(x, y, dot) * (isNear ? 0.5 : 1), { station: station.i });
    }
    for (const train of drawnTrains)
      if (train.canBePicked) offer(distanceToTrain(x, y, train) * (isNear ? 0.55 : 0.95), { train: train.train });
    if (found || !shown.futureYear) return found;
    // a future line anywhere along its way
    least = Math.min(least, LINE_REACH);
    network.fut.forEach((line, index) => {
      if (isFutureShown(index)) offer(distanceToLine(x, y, line), { future: index });
    });
    return found;
  };
}

import { clamp, rideShare, smooth } from '../engine/math.js';

/**
 * What a train does before and after its trip. At its last station it lets everybody out, rolls to a turning track behind the station,
 * changes to the other side and comes back as the next train. Trains that end on the way, or come from or go to a depot, run in and out
 * along the line.
 */
export const READY = 27, // seconds before its departure a train stands at the platform
  CROSSOVER = [80, 160]; // metres behind a station: between these a train changes sides
const DOORS_CLOSED = 28, // seconds after the arrival
  ROLL_TIME = 36, // seconds between the platform and the turning track
  TURNING_TRACK = 232, // metres behind the station
  LONGEST_TURN = 720, // seconds: a train that would have to wait longer goes to the depot
  RUN_OUT = 700, // metres a train is seen running on along the line, or coming in
  RUN_OUT_TIME = 57,
  NEVER = -1e9;

const rolled = (distance, seconds) => {
  if (seconds <= 0) return 0;
  if (distance == RUN_OUT) return seconds < 14 ? (seconds * seconds) / 2 : 14 * (seconds - 7);
  return distance * rideShare(Math.min(1, seconds / ROLL_TIME), 0.28);
};

/** Metres a train is beyond its last station, or before its first one when negative. 0 during its trip */
export const beyond = ({ before, after, start }, time) => {
  if (!after) return 0;
  if (time > after.at) return rolled(after.distance, time - after.at);
  const ready = start - READY;
  if (time >= ready) return 0;
  return -(time < before.turnsAt ? rolled(TURNING_TRACK, time - before.from) : rolled(before.distance, ready - time));
};
/** Still facing the way it came */
export const isTurned = ({ before }, time) => Boolean(before) && time < before.turnsAt;
/** How far to its side of the line a train is while it changes sides: 1 to -1 */
export const sideShare = (metres) => {
  const [from, to] = CROSSOVER;
  return 1 - 2 * smooth(clamp((metres - from) / (to - from)));
};
/** The side a car runs on some metres beyond the station: 1 where trains of its direction run, -1 on the other side */
export const sideBeyond = (run, time, metres) => {
  const { before, after, start } = run,
    isAfter = time > after.at,
    near = !isAfter && isTurned(run, time) ? -1 : 1;
  let far = near;
  if (isAfter) far = 1 - 2 * after.lane;
  else if (time < start - READY) far = 2 * before.lane - 1;
  return near == far ? near : near * sideShare(metres);
};

// The pieces of track around the end of a line, booked as [piece, from, to]. Turning track 0 is straight on, 1 on the other side
const TO_TURNING_TRACK = 2,
  FROM_TURNING_TRACK = 3,
  PLATFORM = 4;
const wayOut = (lane, arrival, time) => [
    [PLATFORM, arrival - 20, time + 20],
    [TO_TURNING_TRACK, time, time + ROLL_TIME],
    ...(lane ? [[FROM_TURNING_TRACK, time, time + ROLL_TIME]] : []),
  ],
  wayIn = (lane, time) => [
    [FROM_TURNING_TRACK, time, time + ROLL_TIME - 3],
    ...(lane ? [] : [[TO_TURNING_TRACK, time, time + ROLL_TIME - 3]]),
  ];

const makeBookings = () => {
  const QUARTER = 900,
    booked = {};
  const quartersOf = (pieces) => {
    const from = Math.floor(Math.min(...pieces.map((piece) => piece[1])) / QUARTER),
      to = Math.ceil(Math.max(...pieces.map((piece) => piece[2])) / QUARTER);
    return Array.from({ length: to - from }, (_, i) => from + i);
  };
  const meet = (a, b) => a.some(([piece, from, to]) => b.some((other) => piece == other[0] && from < other[2] && other[1] < to));
  return {
    isFree: (pieces) => !quartersOf(pieces).some((quarter) => booked[quarter]?.some((others) => meet(others, pieces))),
    book: (pieces) => quartersOf(pieces).forEach((quarter) => (booked[quarter] ??= []).push(pieces)),
  };
};
// where the line goes on, the trains that pass need the tracks too
const bookPassing = ({ line, station, isUp }, runs, { book }) => {
  for (const { line: runLine, pattern, start, isUp: goesUp } of runs) {
    const n = runLine == line ? pattern.at.get(station) : undefined;
    if (n === undefined) continue;
    const isFirst = n == 0,
      isLast = n == pattern.s.length - 1,
      arrival = start + (isFirst ? pattern.d[0] - READY : pattern.a[n]),
      departure = isLast ? arrival + DOORS_CLOSED : start + pattern.d[n];
    if (goesUp == isUp) {
      if (isLast) continue;
      book([
        [PLATFORM, arrival - 20, departure + 20],
        [TO_TURNING_TRACK, departure, departure + 25],
        [0, departure + 8, departure + 45],
      ]);
    } else if (!isFirst)
      book([
        [1, arrival - 50, arrival - 12],
        [FROM_TURNING_TRACK, arrival - 35, departure],
      ]);
  }
};

// Which train becomes which: the one that came last and has time enough
const pairUp = ({ coming, going }) => {
  const waiting = new Set(coming),
    fromDepot = [],
    pairs = [];
  for (const next of going) {
    const rollsAt = next.start - READY - ROLL_TIME;
    let found = null;
    for (const run of waiting)
      if (run.end + DOORS_CLOSED + ROLL_TIME + 3 <= rollsAt && next.start - run.end < LONGEST_TURN) found = run;
    if (found) {
      waiting.delete(found);
      pairs.push({ run: found, next, rollsAt });
    } else fromDepot.push({ next, rollsAt });
  }
  pairs.sort((a, b) => a.run.end - b.run.end);
  return { pairs, toDepot: waiting, fromDepot };
};

const planEnd = (end, runs, lines) => {
  const { line, station, isUp } = end,
    order = lines[line].st,
    isEndOfLine = station == (isUp ? order.at(-1) : order[0]),
    bookings = makeBookings(),
    { isFree, book } = bookings;
  end.coming.sort((a, b) => a.end - b.end);
  if (!isEndOfLine) bookPassing(end, runs, bookings);

  const arrivals = runs
    .filter((run) => run.line == line && run.isUp == isUp && run.pattern.at.get(station) > 0)
    .map(({ start, pattern }) => start + pattern.a[pattern.at.get(station)])
    .sort((a, b) => a - b);
  // by then a train has to be away from the platform
  const latest = (run) => (arrivals.find((time) => time > run.end + 1) ?? run.end + 10000) - 45;
  // looks for a turning track, if need be a little later. rest: what else the train needs once it is there
  const findTrack = (run, until, rest) => {
    for (let at = run.end + DOORS_CLOSED; at <= Math.min(latest(run), until); at += 6)
      for (const lane of [0, 1]) {
        const pieces = [...wayOut(lane, run.end, at), ...rest(lane, at)];
        if (!isFree(pieces)) continue;
        book(pieces);
        return { at, lane };
      }
    return null;
  };

  const { pairs, toDepot, fromDepot } = pairUp(end);
  for (const { run, next, rollsAt } of pairs) {
    const track = findTrack(run, rollsAt - ROLL_TIME - 3, (lane, at) => [[lane, at + 8, rollsAt + 22], ...wayIn(lane, rollsAt)]);
    if (track) {
      const { at, lane } = track;
      run.after = { at, distance: TURNING_TRACK, lane, until: at, next };
      next.before = { since: at, from: at, distance: TURNING_TRACK, lane, turnsAt: (at + ROLL_TIME + rollsAt) / 2 };
    } else {
      toDepot.add(run);
      fromDepot.push({ next, rollsAt });
    }
  }

  if (!isEndOfLine) {
    // a train right behind another one does not come rolling in: it is there once the other has left
    for (const { next } of fromDepot) {
      const ready = next.start - READY;
      if (!isFree([[FROM_TURNING_TRACK, ready - 14, ready]]))
        next.before = { since: ready + 6, distance: 0, lane: 1, turnsAt: NEVER };
    }
    return;
  }
  // To and from the depot: they stand on a turning track for a while, as long as nobody else needs it
  for (const run of toDepot) {
    const leaves = Math.max(run.end + 45, Math.min(run.end + 400, latest(run)));
    run.after = { at: leaves, distance: 0, lane: 0, until: leaves };
    for (const stay of [300, 150, 60, 10]) {
      const track = findTrack(run, run.end + 400, (lane, at) => [[lane, at + 8, at + ROLL_TIME + stay]]);
      if (!track) continue;
      const { at, lane } = track;
      run.after = { at, distance: TURNING_TRACK, lane, until: at + ROLL_TIME + stay };
      break;
    }
  }
  for (const { next, rollsAt } of fromDepot) {
    next.before = { since: next.start - READY, distance: 0, lane: 1, turnsAt: NEVER };
    const choices = [240, 100, 30, 0].flatMap((stay) => [1, 0].map((lane) => ({ stay, lane })));
    for (const { stay, lane } of choices) {
      const pieces = [[lane, rollsAt - stay, rollsAt + 22], ...wayIn(lane, rollsAt)];
      if (!isFree(pieces)) continue;
      book(pieces);
      next.before = { since: rollsAt - stay, distance: TURNING_TRACK, lane, turnsAt: NEVER };
      break;
    }
  }
};

const planned = new WeakSet();
/**
 * Gives the runs of a day their before { since, from, distance, lane, turnsAt } and after { at, distance, lane, until, next }: when they
 * roll, how far, on which track, and from when to when they are to be seen.
 */
export function planTurns(runs, lines) {
  if (planned.has(runs)) return;
  planned.add(runs);
  const ends = new Map();
  const endAt = (line, station, isUp) => {
    const key = [line, station, isUp].join();
    if (!ends.has(key)) ends.set(key, { line, station, isUp, coming: [], going: [] });
    return ends.get(key);
  };
  for (const run of runs) {
    const { line, pattern, start, end } = run,
      order = lines[line].st,
      [first, last] = [pattern.s[0], pattern.s.at(-1)];
    run.isUp = order.indexOf(last) > order.indexOf(first);
    endAt(line, last, run.isUp).coming.push(run);
    endAt(line, first, !run.isUp).going.push(run);
    // until something better is found: on along the line, and in along the line
    const leaves = end + DOORS_CLOSED;
    run.after = { at: leaves, distance: RUN_OUT, lane: 0, until: leaves + RUN_OUT_TIME };
    run.before = { since: start - READY - RUN_OUT_TIME, distance: RUN_OUT, lane: 1, turnsAt: NEVER };
  }
  for (const end of ends.values()) planEnd(end, runs, lines);
}

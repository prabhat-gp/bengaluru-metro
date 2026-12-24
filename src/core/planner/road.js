import { hourOf } from './calendar.js';

export const WALK_SPEED = 75, // metres a minute
  WALKABLE = 2600, // metres
  STREET_FACTOR = 1.3, // streets are about this much longer than the straight line
  AUTO_WAIT = 4, // minutes to find one
  BUS_SPEED = 0.75; // of the speed of a car

// km/h of a car until an hour of the day, on working days and on quiet ones. TomTom measured 16.6 on average in 2025
const CAR_SPEEDS = [
  { until: 6, busy: 30, quiet: 30 },
  { until: 8, busy: 22, quiet: 22 },
  { until: 11, busy: 14.6, quiet: 19 },
  { until: 16.5, busy: 17.5, quiet: 19 },
  { until: 21, busy: 13.2, quiet: 19 },
  { until: 22, busy: 22, quiet: 22 },
  { until: 24, busy: 30, quiet: 30 },
];
export const TOP_SPEED = 30;

export const carSpeed = (isQuietDay, t) => {
  const hour = hourOf(t),
    speeds = CAR_SPEEDS.find(({ until }) => hour < until);
  return isQuietDay ? speeds.quiet : speeds.busy;
};

// long ways use faster roads
export const roadMinutes = (km, speed) => (60 * (Math.min(km, 10) + Math.max(0, km - 10) / 3)) / speed;

// the official fare since August 2025
export const autoDayFare = (km) => 36 + 18 * Math.max(0, km - 2);
export const autoFare = (km, t) => Math.round(autoDayFare(km) * (hourOf(t) >= 22 || hourOf(t) < 5 ? 1.5 : 1));

export const walkMinutes = (straightMetres) => Math.max(1, Math.round((straightMetres * STREET_FACTOR) / WALK_SPEED));

// The extra minutes something feels longer than it is
export const walkEffort = (minutes) => 0.3 * minutes + 0.5 * Math.max(0, minutes - 12) + 1.2 * Math.max(0, minutes - 25);
export const autoEffort = (fare) => 5 + 0.3 * fare;
export const busEffort = (walk, wait, ride) => 4 + walkEffort(walk) + 0.3 * wait + 0.25 * ride;

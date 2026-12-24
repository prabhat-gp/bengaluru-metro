export const clamp = (value, min = 0, max = 1) => Math.max(min, Math.min(max, value));

/** 0 to 1 with a soft start and a soft end */
export const smooth = (share) => share * share * (3 - 2 * share);
/** The same, softer still */
export const smoother = (share) => share * share * share * (share * (share * 6 - 15) + 10);

/** The same direction, between minus and plus half a turn */
export const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** How far a train has come between two stops, as a share of the way: it speeds up, rolls, and brakes. ramp: the share of the time for each */
export const rideShare = (time, ramp) => {
  const speed = 1 / (1 - ramp);
  if (time < ramp) return (speed * time * time) / (2 * ramp);
  if (time > 1 - ramp) return 1 - (speed * (1 - time) ** 2) / (2 * ramp);
  return speed * (time - ramp / 2);
};
/** Random numbers from 0 to 1 that are the same every time */
export const seededRandom = (seed) => {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
};

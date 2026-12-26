import { clamp, smooth, smoother, wrapAngle } from '../math.js';

const CURVE = 1.3, // how far out a move goes on its way
  HANDOVER = 700; // milliseconds in which a new move takes over from the one before

/** The least tilt at a distance: from far away the view is from above */
export const minTilt = (distance) => clamp(0.07 + (distance - 2500) / 42000, 0.07, 0.62);

// The shortest way to see it, going up and forward at the same time and down again (van Wijk and Nuij, 2003).
// path: for a share of the time, the share of the ground covered and the distance
const planPath = (from, to) => {
  const ground = Math.hypot(to.x - from.x, to.z - from.z),
    d0 = from.d,
    d1 = to.d;
  if (ground < d0 * 0.02 + 1)
    return { length: Math.abs(Math.log(d1 / d0)) / CURVE, path: (share) => [share, d0 * Math.pow(d1 / d0, share)] };
  const c2 = CURVE * CURVE,
    b0 = (d1 * d1 - d0 * d0 + c2 * c2 * ground * ground) / (2 * d0 * c2 * ground),
    b1 = (d1 * d1 - d0 * d0 - c2 * c2 * ground * ground) / (2 * d1 * c2 * ground),
    r0 = -Math.asinh(b0),
    r1 = -Math.asinh(b1),
    length = (r1 - r0) / CURVE;
  const path = (share) => {
    const r = CURVE * share * length + r0;
    return [(d0 / (c2 * ground)) * (Math.cosh(r0) * Math.tanh(r) - Math.sinh(r0)), (d0 * Math.cosh(r0)) / Math.cosh(r)];
  };
  return { length, path };
};

/** A move from one view to another. Views are { x, y, z, d, p, a }: a point, and the distance, tilt and direction to look at it from */
export const makeFlight = (from, to, ms) => {
  const { length, path } = planPath(from, to),
    way = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z, a: wrapAngle(to.a - from.a) };
  return {
    from,
    to,
    path,
    way,
    time: 0,
    duration: ms || clamp(520 + length * 780 + Math.abs(way.a) * 260, 700, 4600),
    shift: { x: 0, y: 0, z: 0, a: 0 }, // see shiftFlight
    before: null, // the move it takes over from
  };
};
const viewIn = ({ from, to, path, way, time, duration, shift }) => {
  const share = smoother(clamp(time / duration)),
    [ground, d] = path(share),
    least = minTilt(d);
  return {
    x: from.x + way.x * ground + shift.x,
    z: from.z + way.z * ground + shift.z,
    d,
    y: from.y + way.y * share + shift.y,
    p: Math.max(from.p + (to.p - from.p) * share, Math.min(least, Math.max(from.p, to.p, least * 0.9))),
    a: from.a + way.a * share + shift.a,
  };
};
/** The view dt seconds later. A move that starts while another is under way takes over gently, so the camera never stops in between */
export const stepFlight = (flight, dt) => {
  flight.time += dt * 1000;
  const view = viewIn(flight),
    share = flight.before ? Math.min(1, flight.time / Math.min(HANDOVER, flight.duration * 0.6)) : 1;
  if (share >= 1) {
    flight.before = null;
    return view;
  }
  const taken = smooth(share),
    old = stepFlight(flight.before, dt);
  for (const key of ['x', 'z', 'y', 'p']) view[key] = old[key] + (view[key] - old[key]) * taken;
  view.d = old.d * Math.pow(view.d / old.d, taken);
  view.a = old.a + wrapAngle(view.a - old.a) * taken;
  return view;
};
/** The view counts from another point or direction, so the moves under way have to as well */
export const shiftFlight = (flight, by) => {
  for (let move = flight; move; move = move.before)
    for (const key in by) {
      move.shift[key] += by[key];
      move.to[key] += by[key];
    }
};

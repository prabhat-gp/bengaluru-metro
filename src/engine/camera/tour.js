import { wrapAngle } from '../math.js';

const STAY = 9, // seconds at each place
  TURN = 0.075, // radians a second
  SWING = 0.13; // how fast it goes to and fro where it stays

/** From landmark to landmark, and slowly around each. world.sights: { name, x, z, d, p, a } */
export function makeTour({ rig, view, on, sights }) {
  const count = sights.filter(({ isFar }) => !isFar).length; // the tour does not go to those far outside, listed last
  const show = () => {
    const { name, note, ...place } = sights[rig.tour.index];
    Object.assign(rig.tour, { left: STAY, time: 0 });
    rig.goTo(place);
    on.tour?.({ name, note, index: rig.tour.index, count: Math.max(count, rig.tour.index + 1) });
  };
  const stop = () => {
    if (!rig.tour) return;
    rig.tour = null;
    on.tour?.(null);
  };
  const next = (steps = 1) => {
    if (!rig.tour) return;
    rig.tour.index = rig.tour.index < count ? (rig.tour.index + steps + count) % count : steps > 0 ? 0 : count - 1;
    show();
  };
  return {
    stop,
    next,
    start(index = 0) {
      rig.goFree(null);
      rig.unfollow();
      rig.tour = { index, left: STAY, time: 0 };
      show();
    },
    step(dt) {
      if (!rig.tour) return;
      // it turns on the way already, so nothing stops and starts
      if (rig.flight) {
        rig.flight.shift.a += TURN * dt * Math.min(1, rig.flight.time / rig.flight.duration);
        return;
      }
      rig.busyUntil = performance.now() + 500;
      if (sights[rig.tour.index].isFar) {
        // someone chose it: stay in front of it, and go gently to and fro
        rig.tour.time += dt;
        view.a = wrapAngle(view.a + TURN * 0.7 * Math.cos(rig.tour.time * SWING) * dt);
        return;
      }
      view.a = wrapAngle(view.a + TURN * dt);
      rig.tour.left -= dt;
      if (rig.tour.left < 0) next();
    },
  };
}

import * as T from 'three';

/* A train you follow comes to a station: the view moves to the side where the platform is, the roof opens, and a fast clock slows down a little,
   so you see the doors open and people get on and off. When the train leaves, the view goes back to it. */
export function makeStops(K) {
  const { LN, spotOf, clock, cs, view, cam, OPEN, stopTimes } = K,
    SLOW = 5.5, // the clock goes no faster than this while a train stands
    side = new T.Vector3();
  let cur = null, // the stop on screen
    p = 0, // how far the view has moved over, 0 to 1
    speed = 1,
    app = null;
  const ease = (v) => v * v * v * (v * (v * 6 - 15) + 10);

  const find = (now) => {
    const f = cs.follow;
    if (clock.speed) speed = clock.speed;
    if (!f || cs.cabin || cs.cut || view.d > 330 || speed > 12 || now - cs.touched < 6000) return null;
    const { tr } = f,
      t = clock.t + f.off - tr.t0,
      before = 5 + 1.6 * speed,
      after = 3.5 + 0.8 * speed;
    for (let i = 0; i < tr.p.a.length; i++) {
      const [a, d] = stopTimes(tr.p, i);
      if (t < a - before) return null;
      if (t <= d + after) return { key: tr.t0 + tr.line + tr.p.dr + ',' + i, p: tr.p, i };
    }
    return null;
  };
  // where to look from: the platform side, wherever no building is in the way
  const place = ({ p, i }) => {
    const l = LN[p.l],
      q = spotOf(p.s[i], p.l),
      isle = l.isles.includes(l.st[p.s[i]]),
      tx = q[3] * p.dr,
      tz = q[4] * p.dr,
      o = isle ? -1 : 1,
      put = (a, s, y) => new T.Vector3(q[0] + tx * a + tz * o * s, q[1] + y, q[2] + tz * a - tx * o * s),
      base = { x: q[0], z: q[2], under: q[1] < -5, u: new T.Vector3(tz * o, 0, -tx * o), mid: put(0, 0, 0) };
    if (base.under) {
      // the hall is built on whole pieces of 10 m: stand between two columns
      const h = K.below.halls.find((h) => h.i == p.s[i] && h.k == p.l),
        o = h ? (l.L[h.c] - l.st[p.s[i]]) * p.dr : 0;
      return isle
        ? { ...base, cam: put(o + 9, 3.4, 3.95), look: put(o - 2, -3.6, 1.35) }
        : { ...base, cam: put(o + 9, 9.2, 3.95), look: put(o, 3.4, 1.35) };
    }
    const wide = cam.aspect < 1 ? 1.8 : 1;
    let best = null,
      most = -1e9;
    // m: the part of the platform to look at, in metres from its middle. as: how far along to stand
    const look = (m, as) => {
      const L = [];
      for (const a of as) for (const s of [15, 20, 26]) for (const y of [11.5, 15, 21]) L.push([m + a, s * wide, y * wide]);
      K.city
        .sight(
          [-16, -8, 0, 8, 16].map((a) => put(m + a, 4.4, 1.6)),
          L.map((c) => put(...c)),
        )
        .forEach((v, n) => {
          const [a, s, y] = L[n],
            w =
              v * 3 - (Math.abs(a - m) > 20 ? 0.25 : 0) - (a < m ? 0.1 : 0) - (y / wide - 11.5) * 0.035 - (s / wide - 15) * 0.02;
          if (w > most) {
            most = w;
            best = { cam: put(...L[n]), look: put(m + (a - m) * 0.3, 3.4, 1.5) };
          }
        });
    };
    if (K.spot[p.s[i]].some((r) => r[1] > q[1] + 3)) {
      // another line stands above the middle (Jayadeva Hospital): look at either end of the platform, away from it
      look(42, [-14]);
      look(-42, [14]);
    } else look(0, [13, -13, 34, -34]);
    return { ...base, ...best };
  };
  return {
    // the roof can also be opened by the app, to show the way to another platform
    open(v) {
      app = v;
    },
    get k() {
      return ease(p);
    },
    get on() {
      return cur;
    },
    // how fast the clock goes compared with the speed that was chosen
    pace: () => (clock.live || !cur ? 1 : 1 - ease(p) * (1 - Math.min(1, SLOW / Math.max(clock.speed, 0.01)))),
    step(dt, now, jump) {
      const f = find(now);
      if (f && (!cur || cur.key != f.key) && (!cur || p < 0.02 || jump)) cur = { ...place(f), key: f.key };
      const to = f && cur && f.key == cur.key ? 1 : 0;
      if (jump) p = to;
      else p = Math.max(0, Math.min(1, p + ((to ? 1 : -1) * dt) / (cur?.under ? 0.05 : 1.7)));
      if (!p && !to) cur = null;
      if (app) OPEN.value.set(...app);
      else if (cur && !cur.under) OPEN.value.set(cur.x, cur.z, 84 * ease(Math.min(1, p * 1.25)));
      else OPEN.value.set(0, 0, 0);
    },
    // moves the camera over, in the open air
    outside(look) {
      if (!cur || cur.under || !p) return;
      const e = ease(p),
        other = side.copy(cam.position).sub(cur.mid).dot(cur.u) < 0; // it comes from the other side: over the roof, not through it
      cam.position.lerp(cur.cam, e);
      if (other) cam.position.y += 4 * e * (1 - e) * 20;
      look.lerp(cur.look, e);
    },
    // below the ground it stands on the platform
    inside(look) {
      if (!cur || !cur.under || p < 0.5) return false;
      cam.position.copy(cur.cam);
      look.copy(cur.look);
      return true;
    },
  };
}

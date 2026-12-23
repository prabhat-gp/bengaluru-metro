/* What a train does before and after its trip. At its last station it lets everybody out, then it rolls to a turning track behind the station,
   changes over to the other side and comes back as the next train. Worked out from the timetable, once for each kind of day.
   Trains that end on the way, or come from or go to a depot, run in and out along the line. */
export const READY = 27; // seconds before the departure: the train stands at the platform
export const CROSS = [80, 160]; // metres behind the station: between these a train changes over to the other side
const OUT = 28, // seconds after the arrival: the doors have closed
  ROLL = 36, // seconds from the platform to the turning track, or back
  AWAY = 232, // metres from the platform to the turning track
  LONG = 720, // seconds: who would have to wait longer than that goes to the depot
  ON = 700, // metres a train is seen running on along the line, or coming in
  ONT = 57; // seconds this takes

// metres from the platform, x seconds after a train began to roll. The way back is the same in reverse
const roll = (far, x) => {
  if (x <= 0) return 0;
  if (far == ON) return x < 14 ? (x * x) / 2 : 14 * (x - 7);
  x = Math.min(1, x / ROLL);
  const r = 0.28,
    v = 1 / (1 - r);
  return far * (x < r ? (v * x * x) / (2 * r) : x > 1 - r ? 1 - (v * (1 - x) ** 2) / (2 * r) : v * (x - r / 2));
};

/* metres a train is beyond its last station, or (less than 0) before its first one. 0 while it is on its trip */
export const beyond = (tr, t) =>
  !tr.out
    ? 0
    : t > tr.out.at
      ? roll(tr.out.far, t - tr.out.at)
      : t < tr.t0 - READY
        ? -(t < tr.in.flip ? roll(AWAY, t - tr.in.from) : roll(tr.in.far, tr.t0 - READY - t))
        : 0;
/* still facing the way it came, as the train before */
export const turned = (tr, t) => !!tr.in && t < tr.in.flip;
/* where the two sides change places behind a station, 1 to -1 */
export const over = (v) => {
  const x = Math.max(0, Math.min(1, (v - CROSS[0]) / (CROSS[1] - CROSS[0])));
  return 1 - 2 * x * x * (3 - 2 * x);
};
/* on which side a car runs that is v metres beyond the station: 1 where trains of its direction run, -1 on the other side */
export const side = (tr, t, v) => {
  const after = t > tr.out.at,
    a = !after && turned(tr, t) ? -1 : 1,
    b = after ? 1 - 2 * tr.out.lane : t < tr.t0 - READY ? 2 * tr.in.lane - 1 : a;
  return a == b ? a : a * over(v);
};

/* the pieces of track a train takes on its way to turning track 0 (straight on) or 1 (on the other side) and back, each [piece, from, to]:
   0, 1 the turning tracks, 2, 3 the tracks between them and the station, 4 the platform it comes to */
const wayOut = (lane, a, t) => [[4, a - 20, t + 20], [2, t, t + ROLL], ...(lane ? [[3, t, t + ROLL]] : [])],
  wayIn = (lane, t) => [[3, t, t + ROLL - 3], ...(lane ? [] : [[2, t, t + ROLL - 3]])],
  meet = (a, b) => a.some(([p, t0, t1]) => b.some(([q, u0, u1]) => p == q && t0 < u1 && u0 < t1));

/* gives every trip its "in" and "out": when it rolls, on which track, and from when to when it is to be seen */
export function prepare(trips, lines) {
  if (trips.turns) return trips;
  trips.turns = 1;
  const ends = {},
    end = (k, i, up) => (ends[[k, i, up]] ||= { k, i, up, come: [], go: [] });
  for (const tr of trips) {
    const { st } = lines[tr.line],
      s = tr.p.s;
    tr.up = st.indexOf(s.at(-1)) > st.indexOf(s[0]);
    end(tr.line, s.at(-1), tr.up).come.push(tr);
    end(tr.line, s[0], !tr.up).go.push(tr);
    // until something better is found: on along the line, and in along the line
    tr.out = { at: tr.t1 + OUT, far: ON, lane: 0, gone: tr.t1 + OUT + ONT };
    tr.in = { far: ON, lane: 1, flip: -1e9, since: tr.t0 - READY - ONT };
  }
  for (const e of Object.values(ends)) {
    const { st } = lines[e.k],
      last = e.i == (e.up ? st.at(-1) : st[0]),
      used = {}, // what is taken, by quarters of an hour
      quarters = (w) => {
        const o = [];
        for (let q = Math.floor(Math.min(...w.map((x) => x[1])) / 900); q * 900 < Math.max(...w.map((x) => x[2])); q++) o.push(q);
        return o;
      },
      free = (w) => !quarters(w).some((q) => used[q]?.some((u) => meet(u, w))),
      take = (w) => quarters(w).forEach((q) => (used[q] ||= []).push(w));
    e.come.sort((a, b) => a.t1 - b.t1);
    // where the line goes on, the other trains need the tracks too
    if (!last)
      for (const tr of trips) {
        const n = tr.line == e.k ? tr.p.at.get(e.i) : undefined;
        if (n === undefined) continue;
        const a = tr.t0 + (n ? tr.p.a[n] : tr.p.d[0] - READY),
          d = n < tr.p.s.length - 1 ? tr.t0 + tr.p.d[n] : 0;
        if (tr.up == e.up)
          d &&
            take([
              [4, a - 20, d + 20],
              [2, d, d + 25],
              [0, d + 8, d + 45],
            ]);
        else
          n &&
            take([
              [1, a - 50, a - 12],
              [3, a - 35, d || a + OUT],
            ]);
      }
    const arrivals = trips
        .filter((tr) => tr.line == e.k && tr.up == e.up && tr.p.at.get(e.i) > 0)
        .map((tr) => tr.t0 + tr.p.a[tr.p.at.get(e.i)])
        .sort((a, b) => a - b),
      late = (tr) => (arrivals.find((t) => t > tr.t1 + 1) ?? tr.t1 + 1e4) - 45, // by then it has to be away from the platform
      stand = (tr) => Math.max(tr.t1 + 45, Math.min(tr.t1 + 400, late(tr))), // no room behind the station: it stays at the platform
      // looks for a turning track, if need be a little later
      place = (tr, until, rest) => {
        for (let at = tr.t1 + OUT; at <= Math.min(late(tr), until); at += 6)
          for (const lane of [0, 1]) {
            const w = [...wayOut(lane, tr.t1, at), ...rest(lane, at)];
            if (free(w)) return (take(w), { at, lane });
          }
      };
    // which train becomes which: the one that came last and has time enough
    const left = new Set(e.come),
      alone = [],
      pairs = [];
    for (const d of e.go) {
      const back = d.t0 - READY - ROLL;
      let b = null;
      for (const a of left) if (a.t1 + OUT + ROLL + 3 <= back && d.t0 - a.t1 < LONG) b = a;
      if (b) {
        left.delete(b);
        pairs.push([b, d, back]);
      } else alone.push([d, back]);
    }
    for (const [a, d, back] of pairs.sort((p, q) => p[0].t1 - q[0].t1)) {
      const w = place(a, back - ROLL - 3, (lane, at) => [[lane, at + 8, back + 22], ...wayIn(lane, back)]);
      if (w) {
        a.out = { at: w.at, far: AWAY, lane: w.lane, gone: w.at, next: d };
        d.in = { far: AWAY, lane: w.lane, from: w.at, flip: (w.at + ROLL + back) / 2, since: w.at };
      } else {
        left.add(a);
        alone.push([d, back]);
      }
    }
    if (!last) {
      // a train right behind another one does not come rolling in: it is there once the other has left
      for (const [d] of alone)
        if (!free([[3, d.t0 - READY - 14, d.t0 - READY]])) d.in = { far: 0, lane: 1, flip: -1e9, since: d.t0 - READY + 6 };
      continue;
    }
    // to and from the depot: they stand on a turning track for a while, as long as nobody else needs it
    for (const a of left)
      for (const stay of [300, 150, 60, 10]) {
        const w = place(a, a.t1 + 400, (lane, at) => [[lane, at + 8, at + ROLL + stay]]);
        a.out = w
          ? { at: w.at, far: AWAY, lane: w.lane, gone: w.at + ROLL + stay }
          : { at: stand(a), far: 0, lane: 0, gone: stand(a) };
        if (w) break;
      }
    for (const [d, back] of alone) {
      d.in = { far: 0, lane: 1, flip: -1e9, since: d.t0 - READY };
      find: for (const stay of [240, 100, 30, 0])
        for (const lane of [1, 0]) {
          const w = [[lane, back - stay, back + 22], ...wayIn(lane, back)];
          if (!free(w)) continue;
          take(w);
          d.in = { far: AWAY, lane, flip: -1e9, since: back - stay };
          break find;
        }
    }
  }
  return trips;
}

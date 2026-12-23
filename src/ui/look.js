/* What the map shows for every screen: where the camera goes, and the signs, walks and marks that belong to it. */
import { N, P, S, M, st } from '../state.js';
import { t } from '../i18n/index.js';
import { esc, phone, sideways, still, inset } from './base.js';
import { IC } from './icons.js';
import { trip, ends, legsOf, nameOf } from './trip.js';
import { barTop, panelBox } from './sheet.js';

const fly = (v, ms) => M.goTo(v, still ? 1 : ms);

/* the part of the screen that nothing covers, less x at the sides, "top" above and "low" below */
export const room = (x = 0, top = 0, low = 0) => {
  const b = panelBox(),
    bar = barTop();
  if (phone())
    return {
      free: {
        l: 12 + x * 0.6,
        r: innerWidth - 12 - x * 0.6 - (x > 50 ? 10 : 0), // signs keep clear of the buttons at the lower right
        t: 58 + top + inset('t'),
        b: Math.max(170, (bar ?? innerHeight - b.height) - 16 - low),
      },
    };
  if (sideways())
    return {
      free: {
        l: (b.width ? b.right : 0) + 16 + x * 0.6,
        r: innerWidth - 16 - x * 0.6 - (x > 50 ? 10 : 0) - inset('r'),
        t: 34 + top * 0.6,
        b: (bar ?? innerHeight) - 14 - low * 0.6 - (st.v == 'trip' ? 42 : 0), // there lies the button Ride along
      },
    };
  const beside = {
      l: (b.width ? b.right : 0) + 34 + x,
      r: innerWidth - 92 - x,
      t: 42 + top,
      b: (bar ?? innerHeight) - 40 - low,
    },
    under = { ...beside, l: 20 + x, t: b.bottom + 24 + top },
    size = (q) => Math.min(q.r - q.l, q.b - q.t);
  // on a tablet held upright there can be more room below the panel than beside it
  return { free: b.width && innerHeight > innerWidth && size(under) > size(beside) ? under : beside };
};

/* ---------- signs ---------- */
export const tagEx = (e, on, enter) => ({
  x: e.x,
  z: e.z,
  y: on ? 9 : 6,
  ex: e.k,
  cls: on ? 'on' : 's',
  max: on ? 1e9 : 2600, // the one to take is always there
  html:
    on && e.l
      ? `${t(enter ? 'Entrance' : 'Exit')}<b>${esc(e.l)}</b>`
      : on
        ? t(enter ? 'Entrance' : 'Exit')
        : `<b>${e.l ? esc(e.l) : IC.out}</b>`,
});
// One sign for each exit of a station. An exit that comes down on both sides of a road has its sign on the foot bridge between them
export const exTags = (i, sel) =>
  P.ways(i).map(({ ends }) => {
    const on = ends.find((e) => e.k == sel),
      far = ends.length > 1 && ends.find((e) => e.over?.far);
    if (on || !far) return tagEx(on || ends[0], !!on);
    let c = [0];
    far.over.p.forEach((q, n, p) => {
      const l = n ? Math.hypot(q[0] - p[n - 1][0], q[1] - p[n - 1][1]) : 0;
      if (l > c[0]) c = [l, (q[0] + p[n - 1][0]) / 2, (q[1] + p[n - 1][1]) / 2];
    });
    return { ...tagEx(ends[0], 0), x: c[1], z: c[2], y: M.deck(i) + 4 };
  });
const pinOf = (o, below) => {
  const n = nameOf(o);
  return { x: o.x, z: o.z, y: 0, cls: 'pin', below, html: IC.pin + esc(n.length > 30 ? n.slice(0, 28) + '…' : n) };
};
// one end of the trip as lines on the map, in the order you travel, and the signs at its bus stops
const linesOf = (end) => {
  const q = ends()[end],
    l = P.trace(q, end ? st.to : st.from, q.s ? M.deck(q.s.i) + 3.4 : 0); // on the roof of the foot bridge, where it can be seen
  return end ? l : l.map((s) => ({ ...s, p: [...s.p].reverse() })).reverse();
};
const stopTags = (end, low) => {
  const q = ends()[end],
    o = end ? st.to : st.from;
  if (q.mode != 'bus') return [];
  const a = P.stopAt(q.bus),
    z = P.awayAt(q.bus),
    [on, off] = end ? [a, z] : [z, a],
    m = Math.hypot(z.x - o.x, z.z - o.z),
    at = (p) => (p == z ? { below: !low, max: Math.max(700, Math.min(12000, m * 14)) } : { below: p == on, max: 12000 }); // the stop near your place keeps clear of the name of the place
  return [
    { x: on.x, z: on.z, cls: 'on', ...at(on), html: `${t('Bus')}<b>${esc(q.bus.nums[0])}</b>` },
    { x: off.x, z: off.z, cls: 't', ...at(off), html: t('Get off') },
  ];
};
const drawEnds = (near) => {
  const e = ends(),
    l = [];
  M.setWalks([...linesOf(0), ...linesOf(1)]);
  [st.from, st.to].forEach((o, i) => {
    const low = near ? o == near : e[i].s.z < o.z;
    if (o.place) l.push(pinOf(o, low), ...stopTags(i, low));
  });
  return l;
};
const calm = () => {
  M.unfollow();
  M.cut = 0;
  M.exit(null);
  M.open(null);
};
// the trains of the trip, so they stand out on the map
export const markMine = () => M?.mine(st.res?.ways ? trip()?.legs.map((l) => l.trip) : null);

/* ---------- a trip ---------- */
export const lookTrip = (ms) => {
  if (!M) return;
  const j = trip(),
    f = st.foot;
  calm();
  markMine();
  if (st.res && !j) {
    M.setRoute(null);
    M.mark([]);
    return lookWalk(st.res.end, ms);
  }
  if (!st.res && !f) return;
  M.setRoute(legsOf(j));
  if (f) {
    const l = [st.from, st.to].map((o) => o.s || o),
      p = l.map((o) => [o.x, o.z]);
    M.mark([]);
    M.setOnly([]);
    M.setWalks(null);
    M.setTags(l.map((o, i) => ({ ...pinOf(o.lines ? { s: o, name: o.name, x: o.x, z: o.z } : o, o.z > l[1 - i].z) })));
    return fly(M.frame(p, { p: 0.8, a: 0, min: 320, ...room(90, 50, 40) }), ms);
  }
  const main = [j.legs[0].from.i, ...j.legs.map((l) => l.to.i)];
  M.mark(main);
  M.setOnly([...new Set(j.legs.flatMap((l) => l.stops.map((s) => s.s.i)))]);
  M.setTags(drawEnds());
  fly(
    M.frame(
      [
        ...j.legs.flatMap((l) => l.stops.map((s) => [s.s.x, s.s.z])),
        ...linesOf(0).flatMap((l) => l.p),
        ...linesOf(1).flatMap((l) => l.p),
      ],
      { p: 1.02, a: 0, min: 2600, ...room(70, 34, phone() ? 6 : 10) },
    ),
    ms,
  );
};
// close look at one end: the exit lit up, the way to the door running up the screen
export const lookWalk = (end, ms) => {
  if (!M || !st.res) return;
  const c = ends()[end],
    o = end ? st.to : st.from,
    e = P.exit(c.ex) || (!o.place && P.exit(st.ex)),
    p = linesOf(end).flatMap((l) => l.p);
  calm();
  M.setOnly([c.s.i]);
  M.exit(e);
  const l = drawEnds(end ? st.from : o);
  if (o.place) {
    if (e) l.push({ ...tagEx(e, 1, !end), below: end && p.length });
  } else l.push(...exTags(c.s.i, st.ex));
  M.setTags(l);
  if (p.length) {
    const [q0, q1] = [p[0], p.at(-1)],
      L = Math.hypot(q1[0] - q0[0], q1[1] - q0[1]);
    fly(M.frame(p, { p: L > 500 ? 0.92 : 0.74, a: Math.atan2(q0[0] - q1[0], q0[1] - q1[1]), min: 260, ...room(90, 40, 40) }), ms);
  } else if (e) lookExit(e, c.s, ms);
  else allExits(c.s.i, ms);
};
const topOf = (i) => M.spot[i].reduce((a, b) => (a[1] > b[1] ? a : b));
// a view with all exits of a station in it. A foot bridge is best seen along the road it goes over, from its end of the station
const allExits = (i, ms) => {
  const q = topOf(i),
    low = q[1] < 0,
    v = { x: q[0], z: q[2], y: low ? 0 : q[1] * 0.6, d: 300, p: low ? 0.6 : 0.36, a: bestAngle(q) },
    signs = exTags(i).map((e) => [e.x, e.z]),
    out = Math.max(0, ...signs.map((e) => Math.hypot(e[0] - v.x, e[1] - v.z))),
    b = P.exits(i).find((e) => e.over?.long);
  if (!b && out < (phone() || st.v == 'ride' ? 40 : 88)) return fly(v, ms);
  fly(
    M.frame([...signs, [v.x, v.z]], { p: b ? 0.6 : 0.5, a: b ? alongBridge(b, q, 0.4) : v.a, min: 300, ...room(60, 70, 30) }),
    ms,
  );
};
// looking from the end of the station where a foot bridge is, along the tracks. turn: a little to the side where the other exits are
const alongBridge = (e, q, turn = 0) => {
  const p = e.over.p,
    x = p.reduce((s, a) => s + a[0], 0) / p.length - q[0],
    z = p.reduce((s, a) => s + a[1], 0) / p.length - q[2],
    on = Math.sign(x * q[3] + z * q[4]) || 1,
    side = P.exits(e.s).reduce((s, o) => s + (o.over ? 0 : Math.sign((o.z - q[2]) * q[3] - (o.x - q[0]) * q[4])), 0) < 0 ? -1 : 1,
    [c, s] = [Math.cos(turn) * on, Math.sin(turn) * side];
  return Math.atan2(q[3] * c - q[4] * s, q[4] * c + q[3] * s);
};
export const lookExit = (e, s, ms) => {
  if (e.over?.long) {
    // the whole foot bridge, seen along the road it goes over
    const p = P.exits(s.i).flatMap((q) => (q.over?.g == e.over.g ? q.over.p : []));
    return fly(M.frame([...p, [s.x, s.z]], { p: 0.66, a: alongBridge(e, topOf(s.i)), min: 190, ...room(80, 60, 30) }), ms);
  }
  const dx = e.x - s.x,
    dz = e.z - s.z,
    l = Math.hypot(dx, dz);
  fly(
    { x: s.x + dx * 0.8, z: s.z + dz * 0.8, d: 210, p: 0.5, a: l > 4 ? Math.atan2(dx, dz) + 0.35 : bestAngle(M.spot[s.i][0]) },
    ms,
  );
};
// one train of the trip: where you get on, the stops, where you get off
const lookLeg = (l, ms) => {
  calm();
  M.setWalks(null);
  M.setTags(null);
  M.setOnly(l.stops.map((s) => s.s.i));
  M.mark([l.from.i, l.to.i]);
  fly(
    M.frame(
      l.stops.map((s) => [s.s.x, s.s.z]),
      { p: 0.95, a: 0, min: 1500, ...room(70, 34, 20) },
    ),
    ms,
  );
};
// changing trains: the way from one platform to the other
export const lookChange = (p, l, ms) => {
  const c = M.crossing(p.to.i, [p.line, p.trip.p.dr, p.off], [l.line, l.trip.p.dr, l.pf], l.chg);
  M.unfollow();
  M.cabin = 0;
  M.exit(null);
  M.setOnly([]);
  M.setWalks([{ mode: 'cross', p: c.path }]);
  M.setTags([
    { ...c.a, cls: 'on', html: `${t('Get off')}<b>${esc(p.off)}</b>` },
    { ...c.b, cls: 'on', html: `${t('Board')}<b>${esc(l.pf)}</b>` },
  ]);
  M.open(c.open);
  fly(c.view, ms);
  M.cut = c.under;
};
// the step that was tapped in the list
export const lookStep = (key) => {
  if (!M || !key) return;
  const j = trip(),
    i = +key.slice(1);
  if (key == 'a') lookWalk(0);
  else if (key == 'b') lookWalk(1);
  else if (key[0] == 'l') lookLeg(j.legs[i]);
  else if (key[0] == 'c') lookChange(j.legs[i - 1], j.legs[i]);
};

/* ---------- the rest ---------- */
export const whole = (ms) => {
  if (M) fly(M.frame(M.area, { p: 1.16, a: 0, ...(phone() ? room(8, 14, 6) : room(40, 26)) }), ms);
};
// the same screen again, after the room for the map has changed
export const refit = (ms) => {
  if (!M || st.act) return;
  if (st.v == 'trip') st.open === null && lookTrip(ms);
  else if (st.v == 'list') lineView(ms);
  else if (st.v == 'future') whole(ms);
  else if (st.v == 'line') futureView(st.fut, ms);
  else if (st.v == 'stn') st.ex === null && stationView(st.stn, ms);
  else if (st.v == 'home' && !M.following) whole(ms);
};
export const lineView = (ms) => {
  if (!M) return;
  const l = st.line && N.lines[st.line];
  M.unfollow();
  M.setRoute(l ? [[st.line, l.st[0], l.st.at(-1)]] : null);
  M.setOnly(l ? l.st : null);
  M.mark(l ? [l.st[0], l.st.at(-1), ...l.st.filter((i) => S[i].lines.length > 1)] : []);
  if (l)
    fly(
      M.frame(
        l.st.map((i) => [S[i].x, S[i].z]),
        { p: 1.05, a: 0, min: 9000, ...room(50, 20) },
      ),
      ms,
    );
  else whole(ms);
};
export const futureView = (i, ms) => {
  if (!M) return;
  const f = N.fut[i],
    p = [];
  M.unfollow();
  for (let k = 0; k < f.path.length; k += 2) p.push([f.path[k], f.path[k + 1]]);
  fly(M.frame(p, { p: 1.02, a: 0, min: 6000, ...room(60, 20) }), ms);
};
// look at a station from the sunny side, along the track rather than square on
export const bestAngle = (q) => {
  const l = Math.atan2(q[3], q[4]),
    sun = Math.atan2(M.U.uSun.value.x, M.U.uSun.value.z);
  return [0.62, -0.62, Math.PI - 0.62, Math.PI + 0.62].map((a) => l + a).sort((a, b) => Math.cos(b - sun) - Math.cos(a - sun))[0];
};
export const stationView = (i, ms) => {
  M.unfollow();
  const q = topOf(i);
  if (q[1] < 0) fly({ x: q[0], z: q[2], y: -8, d: 330, p: 0.55, a: bestAngle(q) }, ms);
  else allExits(i, ms);
};

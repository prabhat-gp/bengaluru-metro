/* A trip: finding it, the summary that stays in sight, its steps one line each, and the other ways. */
import { N, P, M, st, DAY } from '../state.js';
import { t, tn, stn, place } from '../i18n/index.js';
import { esc } from './base.js';
import { IC } from './icons.js';
import {
  clk,
  clk0,
  dur,
  min,
  mini,
  away,
  far,
  dayName,
  rs,
  every,
  orList,
  comma,
  changes,
  stops,
  badge,
  badges,
  lineName,
  colour,
  exBadge,
} from './format.js';
import { exRow, exList, exName, exSide, noExit, gateNote, maps, gmap, wind } from './exits.js';
import { picture, chgText, across } from './platforms.js';
import { planTime, cityTime, syncClock } from './when.js';
import { show } from '../app.js';

/* ---------- the two ends ----------
   st.res is what the planner found: several ways, the best one first, or "alone" when only one end is needed because the other is that station itself */
export const ofStation = (s) => ({ name: s.name, id: s.id, lines: s.lines, s }),
  ofPlace = (p) => ({ name: p.name, place: 1, i: p.i, x: p.x, z: p.z, type: p.type, note: p.note });
export const nameOf = (o) => (o.me ? t('My location') : o.s ? stn(o.s) : place(o.name));
const at = (o) => (o.place ? { x: o.x, z: o.z, i: o.i } : { s: o.s }),
  HERE = (s) => ({ mode: 'here', s, ex: -1, min: 0, w: 0 });
export const trip = () => st.res?.ways && st.res.ways[st.way]?.list[st.pick];
// each end: {s: station, mode: here, walk, bus or auto, ex: exit, w: minutes on foot, ...}
export const ends = () => {
  const r = st.res;
  if (r.alone) return r.end ? [HERE(r.alone.s), r.alone] : [r.alone, HERE(r.alone.s)];
  const w = r.ways[st.way];
  return [w.a, w.list[st.pick].end];
};
export const legsOf = (j) => (j ? j.legs.map((l) => [l.line, l.from.i, l.to.i]) : null);

export const pickWay = (i) => {
  const n = planTime(),
    w = st.res.ways[i];
  st.way = i;
  if (!w.list) {
    const l = w.deps || P.departures(w, n.day, n.t);
    w.list = l.filter((j, k) => !k || !j.end.none);
  }
  st.pick = w.deps ? w.list.length - 1 : 0; // to arrive in time, the last one that makes it
};
// keep: the same trip at another time, so nothing on the screen has to jump
export const find = (keep) => {
  const n = planTime(),
    a = st.from,
    b = st.to,
    by = st.when?.by,
    c = P.now(),
    same = a.name == b.name && !a.place == !b.place && !a.me,
    way = keep && st.way && st.res?.ways?.[st.way]?.sign; // another way than the best was chosen: it stays
  if (!keep) st.ex = null;
  st.open = null;
  const r = same ? null : by ? P.tripBy(at(a), at(b), n.day, n.t, c.day * DAY + c.t) : P.trip(at(a), at(b), n.day, n.t);
  st.res = r && !r.onfoot && !r.none ? r : null;
  st.none = !!r?.none;
  st.why = r ? '' : same ? 'same' : 'none';
  st.foot = r?.onfoot || r?.none;
  if (st.res?.ways) {
    const i = way ? st.res.ways.findIndex((w) => w.sign == way) : 0;
    if (i > 0) pickWay(i);
    if (i < 1 || !trip()) pickWay(0);
  }
  if (!st.res?.alone && st.res && !trip()) {
    st.res = null;
    st.why = 'none';
  }
  try {
    const k = (o) => (o.me ? '' : o.id || 'p:' + o.name),
      q = new URLSearchParams({ from: k(a), to: k(b) });
    if (k(a) && k(b)) history.replaceState(null, '', '#' + q);
  } catch {}
  syncClock();
  show('trip', keep ? 'same' : true);
};

/* ---------- the steps ----------
   Each one: when, a mark, what to do, and on the right what to look for: the platform or the exit. note: a warning under it. more: what opens when it is tapped. look: what the map shows then */
const busName = (b) => t('Bus {x}', { x: esc(orList(b.nums)) });
const autoText = (q) => comma(t('about {time}', { time: min(q.min) }), rs(q.fare));
const icon = (k) => `<span class="mk">${IC[k]}</span>`;
const plat = (pf) => `<span class="pf"><small>${t('Platform')}</small>${esc(pf)}</span>`;
const exit = (e, enter) => (e ? `<span class="xt"><small>${t(enter ? 'Entrance' : 'Exit')}</small>${exBadge(e)}</span>` : '');
const p_ = (s) => `<p>${s}</p>`;

// from the door to the station. s: when it starts
const comeSteps = (q, o, s) => {
  const e = P.exit(q.ex),
    to = esc(stn(q.s)),
    inside = p_(t('Then {time} to the platform.', { time: min(P.INSIDE) })),
    more = (e ? exRow(e, 1) : noExit(q.s, o)) + inside + maps(q, o, 0),
    note = gateNote(e, q.s, s + P.lead(q) - P.INSIDE * 60),
    name = esc(nameOf(o));
  if (q.mode == 'walk')
    return [
      {
        t: s,
        kind: 'w',
        mk: icon('walk'),
        title: name,
        sub: t('{time} walk to {place}', { time: min(q.w), place: to }),
        right: exit(e, 1),
        note,
        more,
        look: 'a',
      },
    ];
  if (q.mode == 'auto')
    return [
      {
        t: s,
        kind: 'r',
        mk: icon('auto'),
        title: name,
        sub: t('Auto to {place}, {far}: {x}', { place: to, far: far(q.km * 1000), x: autoText(q) }),
        right: exit(e, 1),
        note,
        more,
        look: 'a',
      },
    ];
  const a = P.awayAt(q.bus),
    z = P.stopAt(q.bus),
    t1 = s + q.w2 * 60,
    t2 = t1 + (q.wait + q.ride) * 60;
  return [
    {
      t: s,
      kind: 'w',
      mk: icon('walk'),
      title: name,
      sub: t('{time} walk to the bus stop “{x}”', { time: min(q.w2), x: esc(a.name) }),
      look: 'a',
    },
    busStep(t1, q, a, z),
    {
      t: t2,
      kind: 'w',
      mk: icon('walk'),
      title: esc(z.name),
      sub: t('{time} walk to {place}', { time: min(q.w1), place: to }),
      right: exit(e, 1),
      note,
      more,
      look: 'a',
    },
  ];
};
const busStep = (s, q, a, z) => ({
  t: s,
  kind: 'r',
  mk: icon('bus'),
  title: busName(q.bus),
  sub: comma(t('about {time} with the wait', { time: min(q.wait + q.ride) }), rs(q.fare)),
  more: p_(t('From “{a}”, {every}. Get off at “{b}”.', { a: esc(a.name), b: esc(z.name), every: every(q.every) })),
});
// from the platform to the door
const leaveSteps = (q, o, s) => {
  const e = P.exit(q.ex),
    t1 = s + P.INSIDE * 60,
    out = (then) => ({
      t: s,
      kind: q.mode == 'walk' ? 'w' : 'x',
      mk: icon('out'),
      title: esc(stn(q.s)),
      sub: comma(e ? exName(e) : '', e ? exSide(e, 0, 1) : '', then) || t('Leave the station'),
      right: exit(e),
      note: gateNote(e, q.s, t1),
      more: (e ? exRow(e) : noExit(q.s, o, 1)) + p_(t('{time} to the street.', { time: min(P.INSIDE) })) + maps(q, o, 1),
      look: 'b',
    }),
    home = { t: s + P.lead(q), kind: 'e', mk: icon('pin'), title: esc(nameOf(o)) };
  if (q.mode == 'walk') return [out(t('{time} walk', { time: min(q.w) })), home];
  if (q.mode == 'auto')
    return [out(''), { t: t1, kind: 'r', mk: icon('auto'), title: t('Auto'), sub: `${far(q.km * 1000)}, ${autoText(q)}` }, home];
  const a = P.stopAt(q.bus),
    z = P.awayAt(q.bus),
    t2 = t1 + q.w1 * 60;
  return [
    out(t('{time} walk to the bus stop “{x}”', { time: min(q.w1), x: esc(a.name) })),
    busStep(t2, q, a, z),
    {
      t: t2 + (q.wait + q.ride) * 60,
      kind: 'w',
      mk: icon('walk'),
      title: esc(z.name),
      sub: t('{time} walk', { time: min(q.w2) }),
    },
    home,
  ];
};
const trainStep = (l, i) => ({
  t: l.dep,
  kind: 'l',
  c: colour(l.line),
  mk: badge(l.line, 'l'),
  title: t('{line} to {place}', { line: lineName(l.line), place: esc(stn(l.towards)) }),
  sub: t('From {place}, {stops}, {time}', {
    place: esc(stn(l.from)),
    stops: stops(l.stops.length - 1),
    time: dur(l.arr - l.dep),
  }),
  right: plat(l.pf),
  more: `<ol class="st">${l.stops
    .slice(1)
    .map((s) => `<li><button data-stn="${s.s.i}">${esc(stn(s.s))}</button><span class="n">${clk(s.arr)}</span></li>`)
    .join('')}</ol>`,
  look: 'l' + i,
});
const changeStep = (p, l, i) => {
  const wait = Math.round((l.dep - p.arr - l.chg.t) / 60);
  return {
    t: p.arr,
    kind: 'w',
    mk: icon('change'),
    title: t('Change at {place}', { place: esc(stn(l.from)) }),
    sub: l.chg.same
      ? t('Same platform, {how}', { how: across(l.chg) })
      : t('Platform {a} to {b}: {how}', { a: esc(p.off), b: esc(l.pf), how: across(l.chg) }),
    more: p_(chgText(p, l)) + picture(l.chg, p.off, l.pf) + (wait > 0 ? p_(t('Then {time} to wait.', { time: min(wait) })) : ''),
    look: 'c' + i,
  };
};
export const steps = () => {
  const A = st.from,
    B = st.to,
    r = st.res,
    [a, b] = ends();
  if (r.alone) {
    const s = planTime().t,
      q = r.alone;
    return r.end
      ? leaveSteps(q, B, s)
      : [...comeSteps(q, A, s), { t: s + P.lead(q), kind: 'e', mk: icon('pin'), title: esc(stn(q.s)) }];
  }
  const j = trip();
  return [
    ...(A.place ? comeSteps(a, A, j.dep - P.lead(a)) : []),
    ...j.legs.flatMap((l, i) => [...(i ? [changeStep(j.legs[i - 1], l, i)] : []), trainStep(l, i)]),
    ...(B.place
      ? leaveSteps(b, B, j.arr)
      : [
          {
            t: j.arr,
            kind: 'e',
            mk: icon('out'),
            title: esc(stn(b.s)),
            sub:
              st.ex === null || st.ex === undefined
                ? P.exits(b.s.i).length > 1
                  ? t('Which exit do you need?')
                  : ''
                : comma(exName(P.exit(st.ex)), exSide(P.exit(st.ex), 0, 1)),
            right: exit(P.exit(st.ex)),
            note: gateNote(P.exit(st.ex), b.s, j.arr + P.INSIDE * 60),
            more: exList(b.s),
            look: 'b',
            exits: 1,
          },
        ]),
  ];
};
const stepsHtml = () =>
  `<ol class="steps">${steps()
    .map((s, i) => {
      const on = st.open == i,
        in_ = `<span class="n t">${clk0(s.t)}</span>${s.mk}<span class="tx"><b>${s.title}</b>${s.sub ? `<small>${s.sub}</small>` : ''}</span>${s.right || ''}`;
      return `<li class="sp ${s.kind}"${s.c ? ` style="--c:${s.c}"` : ''}>${
        s.more
          ? `<button class="sr" data-step="${i}" aria-expanded="${on}">${in_}${IC.down}</button>${on ? `<div class="in">${s.more}</div>` : ''}`
          : `<div class="sr">${in_}</div>`
      }${s.note ? `<p class="gn">${s.note}</p>` : ''}</li>`;
    })
    .join('')}</ol>`;

/* ---------- the summary: arrival, lines, changes and the exit. It never scrolls away ---------- */
const chip = (html, cls = '') => `<span class="cp ${cls}">${html}</span>`;
const road = (q) => (q.mode == 'here' ? '' : chip(IC[q.mode] + mini(q.mode == 'walk' ? q.w : P.lead(q) / 60 - P.INSIDE)));
export const exitChip = (b, place) => {
  const e = place ? P.exit(b.ex) : P.exit(st.ex);
  if (e) return `<button class="cx" data-ex="${e.k}">${e.l ? `${t('Exit')}<b>${esc(e.l)}</b>` : exName(e)}</button>`;
  if (!place) return P.exits(b.s.i).length > 1 ? `<button class="cx o" data-a="exits">${t('Choose exit')}</button>` : '';
  const o = st.to;
  return `<span class="cx">${t('Exit on the {side}', { side: wind(P.way(b.s.x, b.s.z, o.x, o.z)) })}</span>`;
};
const dayWord = (later, d) => (!later ? '' : later == 1 && !st.when ? t('tomorrow') : dayName(d));
export const sumHtml = () => {
  const r = st.res;
  if (!r) return '';
  const [a, b] = ends(),
    line = (l) =>
      `<div class="s2">${l
        .filter(Boolean)
        .map((x, i) => `<span>${i ? IC.chev : ''}${x}</span>`)
        .join('')}</div>`;
  if (r.alone) {
    const q = r.alone;
    return `<div class="s1"><h2>${t({ walk: '{time} on foot', bus: '{time} by bus', auto: '{time} by auto' }[q.mode], { time: dur(P.lead(q)) })}</h2></div>${line([road(q), r.end ? exitChip(q, 1) : ''])}`;
  }
  const j = trip(),
    n = cityTime(),
    dep = j.dep - P.lead(a),
    arr = j.arr + P.lead(b),
    wait = dep + (j.day - n.day) * DAY - n.t,
    d = j.day + Math.floor(arr / DAY),
    later = d - P.now().day,
    cost = [a, b].filter((q) => q.fare),
    sum = [0, 1].map((i) => j.fare + cost.reduce((s, q) => s + q.fare[i], 0));
  return `<div class="s1"><h2>${t('Arrive {time}', { time: clk(arr) })}${later > 0 ? ` <small>${dayWord(later, d)}</small>` : ''}</h2><b class="n">${dur(arr - dep)}</b></div>
    ${line([road(a), ...j.legs.map((l) => badge(l.line, 'l')), exitChip(b, st.to.place), road(b)])}
    <p class="m n">${comma(
      t('Leave {time}', { time: clk(dep) }) +
        (!st.when && wait > -60 && wait < 5400 ? ` (${wait < 45 ? t('now') : t('in {time}', { time: away(wait) })})` : ''),
      changes(j.legs.length - 1),
      cost.length ? t('about {time}', { time: rs(sum) }) : rs(sum),
    )}</p>`;
};

/* on a phone, under the summary while the panel is low: what people want next */
export const goHtml = () =>
  `<button class="btn o" data-a="steps">${t('Steps')}</button>${M && !st.res.alone ? `<button class="btn" data-a="ride">${IC.play}${t('Ride along')}</button>` : ''}`;

/* ---------- the other ways, each with what it is better at than the best one ---------- */
const wayName = (w) => {
  const m = st.res.ways[0],
    s = (q) => ({ place: esc(stn(q.s)) }),
    a =
      w.a.mode == 'here' || (w.a.mode == 'walk' && w.a.s == m.a.s && m.a.mode == 'walk')
        ? ''
        : t({ walk: 'Walk to {place}', bus: 'Bus to {place}', auto: 'Auto to {place}' }[w.a.mode], s(w.a)),
    b =
      w.b.mode == 'here'
        ? ''
        : t({ walk: 'Walk from {place}', bus: 'Bus from {place}', auto: 'Auto from {place}' }[w.b.mode], s(w.b));
  return comma(a, b) || w.j.legs.map((l) => lineName(l.line)).join(', ');
};
const good = (w) => {
  const m = st.res.ways[0],
    l = [],
    s = Math.round(m.time - w.time),
    f = m.fare - w.fare,
    k = m.walk - w.walk,
    c = m.changes - w.changes;
  if (s > 2) l.push(t('{n} min faster', { n: s }));
  if (f > 0) l.push(t('₹{n} cheaper', { n: f }));
  if (c > 0) l.push(tn('{n} change less', '{n} changes less', c));
  if (k > 3) l.push(t('{n} min less walking', { n: k }));
  return l.slice(0, 2).join(', ');
};
// an auto for the whole trip: only when the metro is closed or doesn't cover the trip
const autoRow = (d, title) =>
  `<div class="list"><div class="row wy no"><span><b>${title}</b><small>${t('No metro, {far}', { far: far(d.km * 1000) })}</small></span><span class="n"><b>${dur(d.auto * 60)}</b><small>₹${d.fare}</small></span></div></div>`;
const waysHtml = () => {
  const l = st.res.ways
    .map((w, i) =>
      i == st.way
        ? ''
        : `<button class="row wy" data-way="${i}"><span><b>${i ? wayName(w) : t('Best way: {x}', { x: wayName(w) })}</b><small>${i ? good(w) : t('Best mix of time, price, walking and changes')}</small></span><span class="n"><b>${dur(w.time * 60)}</b><small>₹${w.fare}</small></span></button>`,
    )
    .join('');
  return l ? `<div id="others"><h3>${t('Other ways')}</h3><div class="list">${l}</div></div>` : '';
};

const soonHtml = (q) => {
  const f = N.fut[q[0].i],
    v = { line: lineName(f.k), place: esc(nameOf(q[1])), year: f.year };
  return `<p class="note">${
    q[1].note == 'airport'
      ? t('No metro reaches the airport yet. The {line} is planned to, in {year}.', v)
      : t('The {line} is planned to stop closer to {place}, in {year}.', v)
  } <button class="lt" data-fut="${q[0].i}">${t('See it')}</button></p>`;
};
// no metro near enough to be of use: say so, and which stations are the nearest
const noneHtml = (A, B) => {
  const E = [A, B].filter((o) => o.place).map((o) => ({ o, q: P.nearest(o.x, o.z)[0] })),
    soon = [...E]
      .reverse()
      .map(({ o, q }) => [P.soon(o.x, o.z, q.m), o])
      .find((q) => q[0]);
  return `<div><h2>${t('No metro for this trip yet')}</h2><p class="m">${t('Going to a station and back would be as far as going straight there.')}</p></div>${autoRow(st.foot, t('Auto all the way'))}${gmap(A.s || A, B.s || B, 'driving')}<div class="list">${E.map(
    ({ o, q }) =>
      `<button class="row" data-stn="${q.s.i}">${badges(q.s.lines)}<span><b>${esc(stn(q.s))}</b><small>${t('Nearest station to {place}, {far} by road', { place: esc(nameOf(o)), far: far(q.m * 1.3) })}</small></span></button>`,
  ).join('')}</div>${soon ? soonHtml(soon) : ''}`;
};

export const tripHtml = () => {
  const r = st.res,
    A = st.from,
    B = st.to;
  if (!r)
    return st.none
      ? noneHtml(A, B)
      : st.foot
        ? `<div><h2>${t('{time} walk', { time: min(st.foot.walk) })}</h2><p class="m">${t('{a} and {b} are so close that no train is quicker.', { a: esc(nameOf(A)), b: esc(nameOf(B)) })}</p></div>${gmap(A.s || A, B.s || B, 'walking')}`
        : `<p class="note">${st.why == 'same' ? t('Start and end are the same place.') : t('No trains run between these at that time.')}</p>`;
  if (r.alone) {
    const q = r.alone,
      o = r.end ? B : A;
    return `<p class="m">${t('{station} is the best station for {place}, so no train is needed.', { station: esc(stn(q.s)), place: esc(nameOf(o)) })}${
      q.mode != 'walk' && r.direct.walk <= 40 ? ' ' + t('On foot it’s about {time}.', { time: min(r.direct.walk) }) : ''
    }</p>${stepsHtml()}`;
  }
  const n = cityTime(),
    [a, b] = ends(),
    w = r.ways[st.way],
    j = trip(),
    at0 = j.dep - P.lead(a) + (j.day - n.day) * DAY,
    later = Math.floor(at0 / DAY),
    wait = at0 - n.t,
    back = P.last(b.s.i, a.s.i, j.day),
    road = [a, b].filter((q) => q.fare),
    fares = [
      ...road.filter((q) => rs(q.fare)).map((q) => t(q.mode == 'bus' ? 'Bus {x}' : 'Auto {x}', { x: rs(q.fare) })),
      ...(road.some((q) => !rs(q.fare)) ? [t('Bus fare extra')] : []), // the bus timetable has no price for some routes
    ],
    soon = [
      [b, B],
      [a, A],
    ]
      .map(([c, o]) => [o.place && c.mode != 'walk' && P.soon(o.x, o.z, c.m), o])
      .find((q) => q[0]); // a line being built that will stop closer
  const running = P.running(n.day, n.t).length,
    early = n.t > 9000 && n.t < 43200,
    day = later ? (later == 1 ? t('tomorrow') : dayName(n.day + later)) : t('this morning'),
    first = { place: esc(stn(j.legs[0].from)), time: `${clk(w.list[0].dep)}${later ? ' ' + day : ''}` };
  const shut = r.late
    ? `<p class="note">${t('Nothing gets you there by then. These are the first trains that go.')}</p>`
    : r.closed
      ? `<div class="note"><b>${!running ? (st.when ? t('The metro is closed then') : t('The metro is closed now')) : early ? t('No trains from here yet') : t('The last train has gone')}</b><br>${t(
          running && !early ? 'The next one leaves {place} at {time}.' : 'The first one leaves {place} at {time}.',
          first,
        )}</div>${autoRow(r.closed, st.when ? t('Auto at that time') : t('Auto now'))}`
      : '';
  return `${shut}<div class="times" role="group" aria-label="${t('Train times')}">${w.list
    .map((q, i) => `<button class="n" data-dep="${i}" aria-pressed="${i == st.pick}">${clk(q.dep)}</button>`)
    .join('')}</div>
    ${r.direct.better && !r.closed ? `<p class="note">${t('The metro is a long way round for this trip. An auto all the way takes about {time} and costs ₹{n}.', { time: dur(r.direct.auto * 60), n: r.direct.fare })}</p>` : ''}${!r.closed && !st.when && !st.pick && wait > 2700 ? `<p class="note">${t('The next train leaves in {time}.', { time: dur(wait) })}</p>` : ''}
    ${stepsHtml()}
    <p class="m n">${t('Metro ₹{n}', { n: j.fare })}${Math.round(j.card) < j.fare ? ', ' + t('or ₹{n} by card', { n: Math.round(j.card) }) : ''}${fares.map((x) => `. ${x}`).join('')}.${road.length ? ' ' + t('Times on the road are averages for this hour.') : ''}</p>
    ${waysHtml()}
    ${soon ? soonHtml(soon) : ''}
    ${back ? `<p class="m n">${t('Last train back leaves {place} at {time}.', { place: esc(stn(b.s)), time: clk(back.dep) })}</p>` : ''}${
      M ? `<div class="bs sk"><button class="btn" data-a="ride">${IC.play}${t('Ride along')}</button></div>` : ''
    }`;
};

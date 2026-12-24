/* Riding along: one bar at the bottom, from the door to the door. The stops are dots on a line; tap one to go there. */
import { P, M, st, DAY } from '../state.js';
import { t, stn } from '../i18n/index.js';
import { $, esc, morph, phone, still } from './base.js';
import { IC } from './icons.js';
import { clk, min, comma, away, badge, colour, lineName } from './format.js';
import { exList, exName, exSide, noExit, gateNote, maps } from './exits.js';
import { picture, chgText } from './platforms.js';
import { trip, ends, legsOf, nameOf } from './trip.js';
import { lookWalk, lookChange } from './look.js';
import { layout } from './sheet.js';
import { syncClock } from './when.js';
import { show } from '../app.js';

const SPEEDS = [1, 10, 30];

/* ---------- the line with the stops ---------- */
const lineHtml = (r, now) => {
  const { j } = r,
    A = st.from.place,
    B = st.to.place,
    walk = (on, done) => `<span class="rw${on ? ' on' : done ? ' ok' : ''}">${IC.walk}</span>`;
  return `<div class="rl" style="--n:${j.legs.reduce((s, l) => s + l.stops.length, 0)}">${A ? walk(r.at == 'in', r.at != 'in') : ''}${j.legs
    .map((l, i) => {
      const T = l.arr - l.dep,
        f =
          i < r.i || r.at == 'out'
            ? 1
            : i > r.i || r.at == 'in'
              ? 0
              : r.at == 'change'
                ? 1
                : Math.max(0, Math.min(1, (now - l.dep) / T)),
        first = i == 0,
        last = i == j.legs.length - 1;
      return `${first ? '' : `<span class="rw c${r.at == 'change' && r.i == i - 1 ? ' on' : ''}">${IC.change}</span>`}<div class="rg" style="flex:${T};--c:${colour(l.line)}"><i style="width:${(f * 100).toFixed(1)}%"></i>${l.stops
        .map((s, k) => {
          const x = k ? (s.arr - l.dep) / T : 0,
            big = !k || k == l.stops.length - 1;
          return `<button class="dt${big ? ' big' : ''}${f >= x - 0.002 && (f > 0 || r.at != 'in') ? ' ok' : ''}" style="left:${(x * 100).toFixed(1)}%" data-go="${i},${k}" title="${esc(stn(s.s))}" aria-label="${esc(stn(s.s))}"></button>`;
        })
        .join(
          '',
        )}${first ? `<span class="nm a">${esc(stn(l.from))}</span>` : ''}<span class="nm ${last ? 'z' : 'c'}">${esc(stn(l.to))}</span></div>`;
    })
    .join('')}${B ? walk(r.at == 'out', 0) : ''}</div>`;
};

/* ---------- the bar ---------- */
const box = (small, title, sub, right, r, now, extra = '', note = '') =>
  `<div class="rt at-${r.at}"><div class="ri"><small>${small}</small><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}${note ? `<p class="gn">${note}</p>` : ''}</div>${right}</div>${extra}${lineHtml(r, now)}`;
const btn = (a, text, o) => `<button class="btn${o ? ' o' : ''}" data-a="${a}">${text}</button>`;
export const rideHtml = () => {
  const r = st.ride,
    { j, a, b } = r,
    l = j.legs[r.i],
    now = r.now ?? l.dep,
    end = esc(stn(b.s)),
    e0 = P.exit(a.ex),
    e1 = P.exit(b.ex),
    B = st.to;
  if (r.at == 'in') {
    const place = { place: esc(stn(a.s)) };
    return box(
      t('First'),
      t({ walk: 'Walk to {place}', bus: 'Take the bus to {place}', auto: 'Take an auto to {place}' }[a.mode], place),
      `${comma(min(a.mode == 'walk' ? a.w : P.lead(a) / 60 - P.INSIDE), e0 ? exName(e0, 1) : '')}. ${t('Then platform {a} for the {line} to {place}, at {time}.', { a: esc(l.pf), line: lineName(l.line), place: esc(stn(l.towards)), time: clk(l.dep) })}`,
      `<div class="rc">${btn('endride', t('End ride'), 1)}${btn('getin', t('Get on the train'))}</div>`,
      r,
      now,
    );
  }
  if (r.at == 'out')
    return box(
      t('You’re at {place}', { place: end }),
      !B.place ? t('You’ve arrived') : e1 ? (e1.l ? t('Take exit {l}', { l: esc(e1.l) }) : exName(e1)) : t('Leave the station'),
      B.place
        ? t('{x}. You’d be there at {time}.', {
            x: comma(
              e1 ? exSide(e1, 0, 1) : '',
              t({ walk: 'then {time} walk to {place}', bus: 'then a bus to {place}', auto: 'then an auto to {place}' }[b.mode], {
                time: min(b.w),
                place: esc(nameOf(B)),
              }),
            ).replace(/^./, (c) => c.toUpperCase()),
            time: clk(j.arr + P.lead(b)),
          })
        : P.exits(b.s.i).length > 1
          ? t('Which exit do you need?')
          : '',
      `<div class="rc">${btn('ride', t('Ride again'), 1)}${btn('endride', t('Done'))}</div>`,
      r,
      now,
      B.place ? (e1 ? '' : noExit(b.s, B, 1)) + maps(b, B, 1) : `<div class="rx">${exList(b.s)}</div>`,
      B.place ? gateNote(e1, b.s, j.arr + P.INSIDE * 60) : '',
    );
  const nl = j.legs[r.i + 1];
  if (r.at == 'change')
    return box(
      t('Change here'),
      esc(stn(l.to)),
      chgText(l, nl),
      `<div class="rp">${picture(nl.chg, l.off, nl.pf)}<div class="rc">${btn('endride', t('End ride'), 1)}${btn('skip', t('Board now'))}</div></div>`,
      r,
      now,
    );
  const k = l.stops.findIndex((s, i) => i && s.arr > now),
    nx = l.stops[k < 0 ? l.stops.length - 1 : k],
    here = l.stops.find((s) => now >= s.arr && now <= s.dep + 3),
    s = here || nx,
    left = l.stops.length - 1 - l.stops.indexOf(nx),
    lastStop = s == l.stops.at(-1);
  const what = nl
    ? lastStop
      ? t('Get ready to change to the {line}, platform {a}', { line: lineName(nl.line), a: esc(nl.pf) })
      : t('Change at {place} for the {line}', { place: esc(stn(l.to)), line: lineName(nl.line) })
    : lastStop
      ? ''
      : t('Get off at {place}', { place: end });
  const c = (id, icon, label, on, attr) =>
    `<button class="rb${attr ? ' fl' : ''}" ${attr || `data-a="${id}"`} title="${label}" aria-label="${label}"${on === undefined ? '' : ` aria-pressed="${on}"`}>${icon}</button>`;
  return box(
    here ? t('Now at') : nx.arr - now < 45 ? t('Next stop') : t('Next stop, {time}', { time: away(nx.arr - now) }),
    `${badge(l.line, 'l')}${esc(stn(s.s))}`,
    !nl && lastStop
      ? `<span class="gt">${t('Get off here')}</span>${B.place && e1 ? `${e1.l ? `<span class="cx">${t('Exit')}<b>${esc(e1.l)}</b></span>` : `<b>${exName(e1)}</b>`} ${e1.l ? exSide(e1) : ''}` : ''}`
      : `${what}${left > 0 && !lastStop ? ` · ${t(left == 1 ? '1 stop more' : '{n} stops more', { n: left })}` : ''}${r.under ? ` · ${t('Underground')}` : ''}`,
    `<div class="rc">${c('pause', r.paused ? IC.play : IC.pause, r.paused ? t('Go on') : t('Pause'))}${c('skip', IC.next, t('Next stop'))}<button class="rb n fl" data-a="speed" title="${t('Speed')}" aria-label="${t('Speed')}: ${r.sp}×">${r.sp}×</button>${c('', r.cab ? IC.outside : IC.cab, r.cab ? t('Outside view') : t('Driver’s view'), undefined, `data-cab="${r.cab ? 0 : 1}"`)}${c('endride', IC.x, t('End ride'))}</div>`,
    r,
    now,
  );
};
export const drawRide = () => {
  const e = $('ride');
  if (!st.ride) return;
  const was = e.hidden ? 0 : e.offsetHeight;
  e.hidden = false;
  morph(e, rideHtml());
  if (Math.abs(e.offsetHeight - was) > 3) layout();
};

/* ---------- moving along ---------- */
const setTo = (r, s) => {
  const d = Math.floor(s / DAY);
  r.off = d * DAY;
  r.now = s;
  M.setTime(r.j.day + d, s - r.off);
  M.clock.speed = r.at == 'go' ? (r.paused ? 0 : r.sp) : 1;
};
// the view that belongs to this part of the ride
export const rideView = (ms) => {
  const r = st.ride,
    l = r.j.legs[r.i];
  if (r.at == 'change') return lookChange(l, r.j.legs[r.i + 1], ms);
  if (r.at != 'go') return lookWalk(r.at == 'in' ? 0 : 1, ms);
  if (!M.following) M.follow({ tr: l.trip, off: r.off }); // somebody has looked elsewhere
  M.goTo({ d: phone() ? 120 : 92, p: 0.25, a: 0.5 }, still ? 1 : ms);
};
const startLeg = (i) => {
  const r = st.ride,
    l = r.j.legs[i];
  r.i = i;
  r.at = 'go';
  M.exit(null);
  M.setWalks(null);
  M.setTags(null);
  M.setOnly(r.j.legs.flatMap((l) => l.stops.map((s) => s.s.i)));
  M.open(null);
  M.cut = 0;
  setTo(r, l.dep - (r.sp > 10 ? 8 : 21)); // in time to see the doors open and people get on
  M.follow({ tr: l.trip, off: r.off });
  M.cabin = r.cab;
  rideView();
};
export const ride = () => {
  const j = trip();
  if (!M || !j) return;
  const [a, b] = ends();
  st.ride = { j, a, b, i: 0, sp: 10, cab: 0, at: 'in', paused: false };
  st.open = null;
  M.setRoute(legsOf(j));
  M.mark([j.legs[0].from.i, ...j.legs.map((l) => l.to.i)]);
  M.cabin = 0;
  show('ride', true);
  if (st.from.place) {
    setTo(st.ride, j.dep - P.lead(a));
    drawRide(); // first the bar, then a view that fits above it
    lookWalk(0);
  } else startLeg(0);
  drawRide();
};
export const getIn = () => {
  startLeg(0);
  drawRide();
};
// this train has brought you there and its doors have been open for a moment
const doneAt = (r, l) => l.arr + (r.sp > 10 ? 2 : 13);
// off this train: to the next one, or out of the station
const endLeg = () => {
  const r = st.ride;
  if (r.i == r.j.legs.length - 1) {
    r.at = 'out';
    r.now = r.j.arr;
    M.clock.speed = 1;
    M.cabin = 0;
    M.cut = 0;
    drawRide();
    lookWalk(1);
  } else {
    M.clock.speed = 0;
    r.at = 'change';
    r.since = performance.now();
    drawRide();
    lookChange(r.j.legs[r.i], r.j.legs[r.i + 1]);
  }
};
export const rideTick = () => {
  const r = st.ride;
  if (!r || !M) return;
  if (r.at == 'go') {
    r.off = (M.clock.day - r.j.day) * DAY; // at midnight the clock starts over
    r.now = r.off + M.clock.t;
    const l = r.j.legs[r.i];
    r.under = M.trainInfo({ tr: l.trip, off: r.off }).under;
    if (r.now >= doneAt(r, l)) return endLeg();
  } else if (r.at == 'change' && performance.now() - r.since > 12000) return board();
  drawRide();
};
const board = () => {
  const r = st.ride;
  if (r?.at != 'change') return;
  startLeg(r.i + 1);
  drawRide();
};
// to a stop of the trip: a moment before the train gets there, so you see it come in
export const rideGo = (i, k) => {
  const r = st.ride,
    l = r.j.legs[i];
  if (r.at != 'go' || r.i != i) startLeg(i);
  if (k) {
    setTo(r, l.stops[k].arr - 2 * Math.max(1, Math.min(6, r.sp)));
    M.follow({ tr: l.trip, off: r.off }, 1);
  }
  drawRide();
};
export const skip = () => {
  const r = st.ride;
  if (r.at == 'change') return board();
  if (r.at != 'go') return;
  const l = r.j.legs[r.i],
    k = l.stops.findIndex((s, i) => i && s.arr > r.now + 3 + 2 * Math.max(1, Math.min(6, r.sp)));
  if (k > 0) return rideGo(r.i, k);
  setTo(r, doneAt(r, l)); // already coming in at the last stop, or standing there: on you go
  endLeg();
};
export const pause = () => {
  const r = st.ride;
  r.paused = !r.paused;
  if (r.at == 'go') M.clock.speed = r.paused ? 0 : r.sp;
  drawRide();
};
export const speed = () => {
  const r = st.ride;
  r.sp = SPEEDS[(SPEEDS.indexOf(r.sp) + 1) % SPEEDS.length];
  r.paused = false;
  if (r.at == 'go') M.clock.speed = r.sp;
  drawRide();
};
export const setCab = (v) => {
  M.cabin = v;
  if (st.ride) {
    st.ride.cab = v;
    drawRide();
  }
};
export const endRide = (quiet) => {
  if (!st.ride) return;
  st.ride = null;
  $('ride').hidden = true;
  M.unfollow();
  M.open(null);
  M.cut = 0;
  M.cabin = 0;
  syncClock();
  if (quiet !== 1) show(st.res ? 'trip' : 'home', true);
};

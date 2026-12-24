/* The time: leave now, leave at, or arrive by. And the clock of the city, which follows the trip on the screen. */
import { P, M, st, DAY } from '../state.js';
import { t } from '../i18n/index.js';
import { $ } from './base.js';
import { IC } from './icons.js';
import { clk, dayName } from './format.js';
import { trip, ends, find } from './trip.js';
import { show } from '../app.js';
import { endRide } from './ride.js';

const run = (day, s) => ({ day: day + Math.floor(s / DAY), t: ((s % DAY) + DAY) % DAY });
// the time a trip is planned for: the start, or the latest arrival
export const planTime = () => {
  const w = st.when;
  if (!w) return P.now();
  return w.by ? { day: w.day, t: w.t } : run(w.day, w.t + (Date.now() - w.set) / 1000);
};
// the time it is in the city on the screen: now, the time picked, or the moment you have to leave to arrive in time
export const cityTime = () => {
  const w = st.when;
  if (!w) return P.now();
  const s = (Date.now() - w.set) / 1000;
  if (!w.by) return run(w.day, w.t + s);
  const j = st.res?.by && !st.res.late && trip();
  return j ? run(j.day, j.dep - P.lead(ends()[0]) + s) : P.now();
};
export const syncClock = () => {
  if (!M || st.ride) return;
  if (!st.when) return M.setLive();
  const n = cityTime();
  M.setTime(n.day, n.t);
  M.clock.speed = 1;
};

/* mode: 'now', 'at' or 'by' */
export const setWhen = (mode, day, s) => {
  st.when = mode == 'now' ? null : { day, t: s, set: Date.now(), by: mode == 'by' };
  if (st.ride) endRide();
  if (st.from && st.to && st.v == 'trip') find(true);
  else show(st.v);
  syncClock();
  if (M && M.mode != 'auto') M.mode = 'auto';
};

export const whenText = (short) => {
  const w = st.when;
  if (!w) return short ? t('Now') : t('Leave now');
  const near = w.day != P.now().day ? dayName(w.day) + ', ' : '',
    v = { time: near + clk(w.t) };
  return w.by ? t(short ? 'By {time}' : 'Arrive by {time}', v) : short ? v.time : t('Leave at {time}', v);
};
const hhmm = (s) => `${String((s / 3600) | 0).padStart(2, '0')}:${String(((s / 60) % 60) | 0).padStart(2, '0')}`;
// the chooser under From and To
export const whenHtml = () => {
  const w = st.when,
    n = w || P.now(),
    d0 = P.now().day,
    mode = !w ? 'now' : w.by ? 'by' : 'at';
  return `<button id="wb" class="chip" data-a="when" aria-expanded="${!!st.whenOpen}">${IC.time}<span>${whenText()}</span>${IC.down}</button>${
    st.whenOpen
      ? `<div id="wp"><div class="sg" role="group" aria-label="${t('Time')}">${[
          ['now', t('Now')],
          ['at', t('Leave at')],
          ['by', t('Arrive by')],
        ]
          .map(([k, x]) => `<button data-when="${k}" aria-pressed="${k == mode}">${x}</button>`)
          .join('')}</div>${
          w
            ? `<div class="g"><select id="wd" aria-label="${t('Day')}">${Array.from({ length: 10 }, (_, i) => `<option value="${d0 + i}"${d0 + i == n.day ? ' selected' : ''}>${dayName(d0 + i)}</option>`).join('')}</select><input id="wt" type="time" aria-label="${t('Time')}" value="${hhmm(n.t)}"></div>`
            : ''
        }</div>`
      : ''
  }`;
};
export const pickMode = (mode) => {
  if (mode == 'now') {
    st.whenOpen = false;
    return setWhen('now');
  }
  const w = st.when;
  if (w) return setWhen(mode, w.day, w.t);
  // a sensible first guess: the next full quarter of an hour, or an hour from now to arrive
  const n = P.now(),
    s = Math.ceil((n.t + (mode == 'by' ? 3600 : 300)) / 900) * 900;
  setWhen(mode, n.day + Math.floor(s / DAY), s % DAY);
};
export const readWhen = () => {
  const [h, m] = $('wt').value.split(':').map(Number);
  setWhen(st.when?.by ? 'by' : 'at', +$('wd').value, $('wt').value ? h * 3600 + m * 60 : planTime().t); // emptied: the time stays
};

/* ---------- the clock at the top: the time in the city, and its light ---------- */
export const LIGHT_BACK = 120; // seconds after which the light is real again
let lightT = 0;
export const setLight = (k) => {
  if (!M) return;
  M.mode = k;
  lightT = performance.now();
};
export const lightTick = () => {
  if (M && M.mode != 'auto' && performance.now() - lightT > LIGHT_BACK * 1000) {
    M.mode = 'auto';
    if (!$('pop').hidden) pop(1);
  }
};
const popHtml = () => {
  const n = cityTime(),
    d0 = P.now().day,
    m = Math.round(n.t / 300) * 5;
  return `<div><small>${t('Time in the city')}</small><p class="pt"><b class="n" id="pn">${clk(n.t)}</b><span>${dayName(n.day)}</span></p>
    <input id="pr" type="range" min="0" max="1435" step="5" value="${m}" data-day="${Math.max(d0, n.day)}" aria-label="${t('Time in the city')}"></div>
    <div class="bs" id="plive"${st.when ? '' : ' hidden'}><button class="btn" data-a="live">${t('Back to now')}</button></div>
    <div><small>${t('Light')}</small><div class="sg" role="group" aria-label="${t('Light')}" style="margin-top:5px">${[
      ['auto', t('Real')],
      ['day', t('Day')],
      ['dusk', t('Sunset')],
      ['night', t('Night')],
    ]
      .map(([k, x]) => `<button data-light="${k}" aria-pressed="${(M ? M.mode : 'auto') == k}">${x}</button>`)
      .join(
        '',
      )}</div>${M && M.mode != 'auto' ? `<small class="ln2">${t('The real light comes back by itself after 2 minutes.')}</small>` : ''}</div>`;
};
export const pop = (v) => {
  $('pop').hidden = !v;
  $('time').setAttribute('aria-expanded', !!v);
  if (v) $('pop').innerHTML = popHtml();
};

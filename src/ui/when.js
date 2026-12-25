import { planner, scene, state, DAY } from '../state.js';
import { t } from '../i18n/index.js';
import { $ } from './base.js';
import { icons } from './icons.js';
import { clock, dayName } from './format.js';
import { currentTrip, tripEnds, findTrip } from './trip.js';
import { showView } from './view.js';
import { endRide } from './ride.js';

const DAYS_AHEAD = 10,
  QUARTER = 900,
  LIGHT_BACK = 120; // seconds until the real light comes back

const momentOf = (day, seconds) => ({ day: day + Math.floor(seconds / DAY), t: ((seconds % DAY) + DAY) % DAY });

/** The time to plan for. A time picked to leave goes on like a clock */
export const planTime = () => {
  const { when } = state;
  if (!when) return planner.now();
  return when.by ? { day: when.day, t: when.t } : momentOf(when.day, when.t + (Date.now() - when.set) / 1000);
};
/** The time the city shows: now, the time picked, or the moment to leave to arrive in time */
export const cityTime = () => {
  const { when, result } = state;
  if (!when?.by) return planTime();
  const trip = result?.by && !result.late && currentTrip();
  if (!trip) return planner.now();
  return momentOf(trip.day, trip.dep - planner.leadSeconds(tripEnds()[0]) + (Date.now() - when.set) / 1000);
};
export const syncClock = () => {
  if (!scene || state.ride) return;
  if (!state.when) return scene.setLive();
  const { day, t: time } = cityTime();
  scene.setTime(day, time);
  scene.clock.speed = 1;
};

/** mode: now, at (leave) or by (arrive) */
export const setWhen = (mode, day, time) => {
  state.when = mode == 'now' ? null : { day, t: time, set: Date.now(), by: mode == 'by' };
  if (state.ride) endRide();
  if (state.from && state.to && state.view == 'trip') findTrip(true);
  else showView(state.view);
  syncClock();
  if (scene && scene.mode != 'auto') scene.mode = 'auto';
};
export const pickWhenMode = (mode) => {
  if (mode == 'now') {
    state.whenOpen = false;
    return setWhen('now');
  }
  const { when } = state;
  if (when) return setWhen(mode, when.day, when.t);
  // the next full quarter of an hour, or an hour from now to arrive
  const now = planner.now(),
    time = Math.ceil((now.t + (mode == 'by' ? 3600 : 300)) / QUARTER) * QUARTER;
  setWhen(mode, now.day + Math.floor(time / DAY), time % DAY);
};
export const readWhenFields = () => {
  const { value } = $('when-time'),
    [hours, mins] = value.split(':').map(Number);
  setWhen(state.when?.by ? 'by' : 'at', +$('when-day').value, value ? hours * 3600 + mins * 60 : planTime().t);
};

const choices = (attribute, options, chosen) =>
  options.map(([id, label]) => `<button ${attribute}="${id}" aria-pressed="${id == chosen}">${label}</button>`).join('');

export const whenText = (short) => {
  const { when } = state;
  if (!when) return short ? t('Now') : t('Leave now');
  const dayPrefix = when.day == planner.now().day ? '' : dayName(when.day) + ', ',
    time = dayPrefix + clock(when.t);
  if (when.by) return t(short ? 'By {time}' : 'Arrive by {time}', { time });
  return short ? time : t('Leave at {time}', { time });
};
const whenFields = ({ day, t: time }) => {
  const today = planner.now().day,
    ahead = Array.from({ length: DAYS_AHEAD }, (_, i) => today + i),
    days = ahead.includes(day) ? ahead : [day, ...ahead], // a time picked before midnight
    options = days.map((d) => `<option value="${d}"${d == day ? ' selected' : ''}>${dayName(d)}</option>`),
    twoDigits = (n) => String(Math.floor(n)).padStart(2, '0'),
    value = `${twoDigits(time / 3600)}:${twoDigits((time / 60) % 60)}`;
  return (
    `<div class="when-fields"><select id="when-day" aria-label="${t('Day')}">${options.join('')}</select>` +
    `<input id="when-time" type="time" aria-label="${t('Time')}" value="${value}"></div>`
  );
};
export const whenHtml = () => {
  const { when, whenOpen } = state,
    mode = !when ? 'now' : when.by ? 'by' : 'at',
    modes = [
      ['now', t('Now')],
      ['at', t('Leave at')],
      ['by', t('Arrive by')],
    ];
  const button =
    `<button id="when-button" class="chip" data-action="when" aria-expanded="${whenOpen}">` +
    `${icons.time}<span>${whenText()}</span>${icons.down}</button>`;
  if (!whenOpen) return button;
  const group = `<div class="choice" role="group" aria-label="${t('Time')}">${choices('data-when', modes, mode)}</div>`;
  return `${button}<div id="when-options">${group}${when ? whenFields(when) : ''}</div>`;
};

let lightSince = 0;
export const setLight = (mode) => {
  if (!scene) return;
  scene.mode = mode;
  lightSince = performance.now();
};
export const lightTick = () => {
  if (!scene || scene.mode == 'auto' || performance.now() - lightSince < LIGHT_BACK * 1000) return;
  scene.mode = 'auto';
  if (!$('time-popup').hidden) showTimePopup(true);
};
const popupHtml = () => {
  const { day, t: time } = cityTime(),
    light = scene ? scene.mode : 'auto',
    lights = [
      ['auto', t('Real')],
      ['day', t('Day')],
      ['dusk', t('Sunset')],
      ['night', t('Night')],
      ['rain', t('Rain')],
    ];
  const slider =
    `<input id="time-slider" type="range" min="0" max="1435" step="5" value="${Math.round(time / 300) * 5}"` +
    ` data-day="${Math.max(planner.now().day, day)}" aria-label="${t('Time in the city')}">`;
  const comesBack = t('The real light comes back by itself after 2 minutes.');
  return (
    `<div><small>${t('Time in the city')}</small>` +
    `<p class="time-head"><b class="digits" id="time-shown">${clock(time)}</b><span>${dayName(day)}</span></p>${slider}</div>` +
    `<div class="buttons" id="time-live"${state.when ? '' : ' hidden'}><button class="btn" data-action="live">${t('Back to now')}</button></div>` +
    `<div><small>${t('Light')}</small>` +
    `<div class="choice" role="group" aria-label="${t('Light')}" style="margin-top:5px">${choices('data-light', lights, light)}</div>` +
    `${light == 'auto' ? '' : `<small class="light-note">${comesBack}</small>`}</div>`
  );
};
export const showTimePopup = (visible) => {
  $('time-popup').hidden = !visible;
  $('time-button').setAttribute('aria-expanded', visible);
  if (visible) $('time-popup').innerHTML = popupHtml();
};

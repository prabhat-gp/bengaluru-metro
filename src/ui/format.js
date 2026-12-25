import { network, planner } from '../state.js';
import { t, tn, lang, locale } from '../i18n/index.js';
import { esc } from './base.js';
import { icons } from './icons.js';

export const clock = (seconds) => planner.clock(seconds);
export const clockShort = (seconds) => clock(seconds).slice(0, -3);

const unbroken = (text) => text.replace(/ /g, '\u00a0');
export const duration = (seconds) => {
  const total = Math.max(1, Math.round(seconds / 60)),
    hours = (total / 60) | 0;
  return unbroken(hours ? t(total % 60 ? '{h} h {m} min' : '{h} h', { h: hours, m: total % 60 }) : t('{n} min', { n: total }));
};
export const minutes = (value) => unbroken(t('{n} min', { n: Math.max(1, Math.round(value)) }));
export const minutesShort = (value) =>
  lang == 'en' ? minutes(value) : unbroken(t('{n} min, short', { n: Math.max(1, Math.round(value)) }));
export const countdown = (seconds) => (seconds < 45 ? t('now') : minutes(Math.max(1, Math.floor(seconds / 60))));
export const distance = (metres) =>
  unbroken(
    metres < 950
      ? t('{n} m', { n: Math.round(metres / 50) * 50 })
      : t('{n} km', { n: (metres / 1000).toFixed(metres < 9950 ? 1 : 0) }),
  );
export const dayName = (day) => {
  const offset = day - planner.now().day;
  if (offset == 0) return t('Today');
  if (offset == 1) return t('Tomorrow');
  const options = { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' };
  return planner.date(day).toLocaleDateString(locale(), options);
};
export const fareText = ([low, high] = []) => {
  if (!high) return '';
  return low == high ? `₹${low}` : t('₹{a} to ₹{b}', { a: low, b: high });
};
export const frequency = (interval) => (interval < 4 ? t('every few minutes') : t('about every {n} min', { n: interval }));
export const orList = (items) =>
  items.length > 1 ? t('{a} or {b}', { a: items.slice(0, -1).join(', '), b: items.at(-1) }) : items[0];
export const commaList = (...parts) => parts.filter(Boolean).join(', ');
export const changeCount = (count) => (count ? tn('{n} change', '{n} changes', count) : t('no change'));
export const stopCount = (count) => tn('{n} stop', '{n} stops', count);

export const LINE_LETTER = { PURPLE: 'P', GREEN: 'G', YELLOW: 'Y', PINK: 'Pk', BLUE: 'B', ORANGE: 'O', GREY: 'Gy', RED: 'R' };
const LINE_NAME = {
  PURPLE: 'Purple Line',
  GREEN: 'Green Line',
  YELLOW: 'Yellow Line',
  PINK: 'Pink Line',
  BLUE: 'Blue Line',
  ORANGE: 'Orange Line',
  GREY: 'Grey Line',
  RED: 'Red Line',
};
export const lineName = (line) => t(LINE_NAME[line]);
export const lineColour = (line) => (network.lines[line] || network.fut.find((planned) => planned.k == line)).c;
// white has too little contrast on the light line colours
export const inkOn = (colour) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255);
  return 0.3 * r + 0.59 * g + 0.11 * b > 0.54 ? '#15181d' : '#fff';
};
export const badge = (line, className = '') => {
  const style = `--colour:${lineColour(line)};--on-colour:${inkOn(lineColour(line))}`;
  return `<span class="badge ${className}" style="${style}" title="${esc(lineName(line))}">${LINE_LETTER[line]}</span>`;
};
export const badges = (lines) => `<span class="badges">${lines.map((line) => badge(line)).join('')}</span>`;

export const exitBadge = (exit) => `<span class="letter-box">${exit.letter ? esc(exit.letter) : icons.out}</span>`;

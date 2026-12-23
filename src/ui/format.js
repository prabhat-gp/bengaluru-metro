/* How times, distances, prices, lines and platforms are written. */
import { N, P } from '../state.js';
import { t, tn, lang, locale } from '../i18n/index.js';
import { esc } from './base.js';
import { IC } from './icons.js';

export const clk = (s) => P.clock(s),
  clk0 = (s) => P.clock(s).slice(0, -3); // without am or pm, where the day part is clear
const one = (s) => s.replace(/ /g, '\u00a0'); // a number and its unit stay on one line
export const dur = (s) => {
  const m = Math.max(1, Math.round(s / 60)),
    h = (m / 60) | 0;
  return one(h ? t(m % 60 ? '{h} h {m} min' : '{h} h', { h, m: m % 60 }) : t('{n} min', { n: m }));
};
export const min = (m) => one(t('{n} min', { n: Math.max(1, Math.round(m)) }));
// for the narrow row of the summary: Kannada and Hindi write minutes shorter there
export const mini = (m) => (lang == 'en' ? min(m) : one(t('{n} min, short', { n: Math.max(1, Math.round(m)) })));
export const away = (s) => (s < 45 ? t('now') : min(Math.max(1, Math.floor(s / 60))));
export const far = (m) =>
  one(m < 950 ? t('{n} m', { n: Math.round(m / 50) * 50 }) : t('{n} km', { n: (m / 1000).toFixed(m < 9950 ? 1 : 0) }));
export const dayName = (d) => {
  const n = d - P.now().day;
  return n == 0
    ? t('Today')
    : n == 1
      ? t('Tomorrow')
      : P.date(d).toLocaleDateString(locale(), { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
};
export const rs = (f) => (!f || !f[1] ? '' : f[0] == f[1] ? `₹${f[0]}` : t('₹{a} to ₹{b}', { a: f[0], b: f[1] }));
export const every = (e) => (e < 4 ? t('every few minutes') : t('about every {n} min', { n: e }));
export const orList = (l) => (l.length > 1 ? t('{a} or {b}', { a: l.slice(0, -1).join(', '), b: l.at(-1) }) : l[0]);
export const comma = (...l) => l.filter(Boolean).join(', ');
export const changes = (n) => (n ? tn('{n} change', '{n} changes', n) : t('no change'));
export const stops = (n) => tn('{n} stop', '{n} stops', n);

/* ---------- lines: always a colour and a letter, so nobody has to tell them apart by colour alone ---------- */
export const LETTER = { PURPLE: 'P', GREEN: 'G', YELLOW: 'Y', PINK: 'Pk', BLUE: 'B', ORANGE: 'O', GREY: 'Gy', RED: 'R' };
/* words */
const NAME = {
  PURPLE: 'Purple Line',
  GREEN: 'Green Line',
  YELLOW: 'Yellow Line',
  PINK: 'Pink Line',
  BLUE: 'Blue Line',
  ORANGE: 'Orange Line',
  GREY: 'Grey Line',
  RED: 'Red Line',
};
/* end */
export const lineName = (k) => t(NAME[k]);
export const colour = (k) => (N.lines[k] || N.fut.find((f) => f.k == k)).c;
// dark letters on the light colours: white ones would have a contrast below 3 there
export const inkOn = (c) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  return 0.3 * r + 0.59 * g + 0.11 * b > 0.54 ? '#15181d' : '#fff';
};
export const badge = (k, cls = '') =>
  `<span class="bg ${cls}" style="--c:${colour(k)};--i:${inkOn(colour(k))}" title="${esc(lineName(k))}">${LETTER[k]}</span>`;
export const badges = (l) => `<span class="ds">${l.map((k) => badge(k)).join('')}</span>`;

/* ---------- exits: a letter as on the signs, and the side it is on ---------- */
export const exBadge = (e) => `<span class="eb">${e && e.l ? esc(e.l) : IC.out}</span>`;

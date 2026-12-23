/* Exits: a letter as on the signs, the side it is on, and what is near it. */
import { P, S, M, st } from '../state.js';
import { t, sign, place } from '../i18n/index.js';
import { esc } from './base.js';
import { IC } from './icons.js';
import { comma, exBadge } from './format.js';

// "north" as "north side", in every language
export const wind = (w) =>
  ({
    north: t('north side'),
    'north-east': t('north-east side'),
    east: t('east side'),
    'south-east': t('south-east side'),
    south: t('south side'),
    'south-west': t('south-west side'),
    west: t('west side'),
    'north-west': t('north-west side'),
  })[w];
const from = (e) => wind(P.way(S[e.s].x, S[e.s].z, e.x, e.z)),
  signOf = (e) => (e.side ? t('{x} side', { x: esc(sign(e.side)) }) : ''),
  road = (e) => e.over?.r && { road: esc(place(e.over.r)) }, // the road its foot bridge goes over
  low = (s) => s.charAt(0).toLowerCase() + s.slice(1);
export const exName = (e, enter) => {
  if (e.l) return t(enter ? 'Entrance {l}' : 'Exit {l}', { l: esc(e.l) });
  if (road(e)) return enter ? t('Foot bridge over {road}', road(e)) : t('Exit by foot bridge');
  if (e.over?.only == 'lift') return t('Lift on the {side}', { side: from(e) });
  return t(enter ? 'Entrance on the {side}' : 'Exit on the {side}', { side: signOf(e) || from(e) });
};
// how it gets to the street, or where that is
const how = (e, enter) => {
  const r = road(e);
  if (r && enter) return e.l ? t('Foot bridge over {road}', r) : '';
  if (r && e.over.far) return t(e.l ? 'Across {road}, by foot bridge' : 'Across {road}', r);
  if (r) return t(e.l ? 'Foot bridge, stairs on the station side' : 'Stairs on the station side');
  if (e.over?.long) return t('By foot bridge');
  return e.l && !e.side ? t('On the {side}', { side: from(e) }) : '';
};
// what comes after the name. mid: in the middle of a sentence
export const exSide = (e, enter, mid) => {
  const s = e.l || road(e) ? signOf(e) : '',
    h = how(e, enter);
  return s && h ? s + ', ' + low(h) : s || (mid ? low(h) : h);
};

/* A gate can be shut: from 10 pm on, some stations keep only one open (BMRCL), and a few gates are reported shut at times. time: when you get there */
export const gateNote = (e, s, time) =>
  e?.shut
    ? t('This gate may be shut.')
    : e && time >= 79200 && P.ways(s.i).length > 1
      ? t('After 10 pm this gate may be shut.')
      : '';

const lift = () => `<span class="wc" title="${t('Wheelchair access')}">${IC.acc}</span>`;
// one exit as a button that shows it on the map
export const exRow = (e, enter) =>
  `<button class="ex" data-ex="${e.k}">${exBadge(e)}<span><b>${exName(e, enter)}</b>${e.acc == 1 ? lift() : ''}${exSide(e, enter) ? `<small>${exSide(e, enter)}</small>` : ''}</span>${M ? IC.chev : ''}</button>`;

export const noExit = (s, o, leaving) =>
  `<p class="note">${t('The exits of this new station aren’t on the map yet.')}${
    o ? ' ' + t(leaving ? 'Leave on the {side}.' : 'Enter on the {side}.', { side: wind(P.way(s.x, s.z, o.x, o.z)) }) : ''
  }</p>`;

/* All exits of a station: one letter, one row. An exit whose foot bridge comes down on both sides of the road has two places to pick in its row.
   Exits on one side of the tracks whose signs say the same share a row */
const nearBy = (...l) => {
  const x = l
    .flatMap((e) => P.around(e.k, 3))
    .sort((a, b) => a.v - b.v)
    .slice(0, 2)
    .map((p) => esc(place(p.name)))
    .join(', ');
  return x && t('Near {x}', { x });
};
const small = (...l) => (l.some(Boolean) ? `<small>${l.filter(Boolean).join('. ')}</small>` : '');
const pick = (e, cls, html) =>
  `<button class="${cls}" data-ex="${e.k}" aria-pressed="${st.ex == e.k}" aria-label="${comma(exName(e), exSide(e, 0, 1))}">${html}</button>`;
const letter = (e) => pick(e, 'eb', e.l ? esc(e.l) : IC.out);
const both = (g) => g.ends.length > 1 && g.ends.some((e) => e.over?.far);
const twoRow = ({ ends }) => {
  const [a, b] = ends,
    same = a.side == b.side;
  return `<div class="xr two" data-ex="${a.k}">${letter(a)}<span><b>${(same && signOf(a)) || t('Foot bridge over {road}', road(a))}</b>${ends
    .map((e) =>
      pick(
        e,
        'xe',
        `<span>${e.over.far ? t('Across {road}', road(e)) : t('Station side')}${small(!same && signOf(e), e.shut && t('May be shut'), nearBy(e))}</span>${e.acc == 1 ? lift() : ''}`,
      ),
    )
    .join('')}</span></div>`;
};
const oneRow = ({ l, ends }) => {
  const e = l[0],
    name = e.l ? signOf(e) : exName(e);
  return `<div class="xr" data-ex="${e.k}">${l.length > 3 ? `<i class="ls">${l.map(letter).join('')}</i>` : l.map(letter).join('')}<span><b>${name || how(e)}</b>${small(name && how(e), l.some((q) => q.shut) && t('May be shut'), nearBy(...ends))}</span>${
    l.some((q) => q.acc == 1) ? lift() : ''
  }</div>`;
};
export function exList(s) {
  const rows = [];
  for (const g of P.ways(s.i)) {
    const e = g.ends[0],
      o = e.side && !both(g) && rows.find((o) => o.side == e.side && o.at == g.at);
    if (o) (o.l.push(e), o.ends.push(...g.ends));
    else rows.push({ two: both(g), side: both(g) ? '' : e.side, at: g.at, l: [e], ends: [...g.ends] });
  }
  if (!rows.length) return noExit(s);
  return `<div class="xl">${rows.map((r) => (r.two ? twoRow(r) : oneRow(r))).join('')}</div>`;
}

/* ---------- links to Google Maps, for live traffic on the way to or from the station ---------- */
const ll = (p) => encodeURIComponent(`${(12.9757 - p.z / 110640).toFixed(5)},${(77.5929 + p.x / 108480).toFixed(5)}`);
export const gmap = (a, b, how) =>
  `<a class="web" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&origin=${ll(a)}&destination=${ll(b)}&travelmode=${how}">${IC.web}${t('Open in Google Maps')}</a>`;
export const maps = (q, o, leaving) => {
  const e = P.exit(q.ex) || q.s,
    [a, b] = leaving ? [e, o] : [o, e];
  return gmap(a, b, { walk: 'walking', bus: 'transit', auto: 'driving' }[q.mode]);
};

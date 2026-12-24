/* The fields From and To: suggestions while typing, and where you are as a starting point. */
import { P, st } from '../state.js';
import { t, stn, place, lang } from '../i18n/index.js';
import { $, esc, phone } from './base.js';
import { IC } from './icons.js';
import { badges, far } from './format.js';
import { ofStation, ofPlace, nameOf, find } from './trip.js';
import { show, say, toast } from '../app.js';
import { canLocate, locate } from './locate.js';

const POP = ['KGWA', 'MAGR', 'WHTM', 'ETCT', 'IDN', 'BSNK'];
export const TYPES = () => ({
  Area: t('Area'),
  Hospital: t('Hospital'),
  College: t('College'),
  School: t('School'),
  Mall: t('Mall'),
  Park: t('Park'),
  Temple: t('Temple'),
  Hotel: t('Hotel'),
  Theatre: t('Theatre'),
  Cinema: t('Cinema'),
  Stadium: t('Stadium'),
  Museum: t('Museum'),
  Market: t('Market'),
  Office: t('Office'),
  Sight: t('Sight'),
  Airport: t('Airport'),
  'Bus station': t('Bus station'),
  'Railway station': t('Railway station'),
});

const rowOf = (e, i) => {
  const b = (mark, name, sub) =>
    `<button class="row" role="option" id="o${i}" data-i="${i}" aria-selected="${i == st.hi}">${mark}<span><b>${name}</b>${sub ? `<small>${sub}</small>` : ''}</span></button>`;
  if (e.me) return b(`<span class="ds">${IC.me}</span>`, t('Use my location'));
  if (e.kind == 'station') {
    const s = e.s,
      own = stn(s),
      also = [
        own != s.name ? s.name : lang == 'en' ? s.kn : '',
        own == s.name && s.full != s.name && !s.full.includes(s.name) ? s.full : '',
      ];
    return b(badges(s.lines), esc(own), also.filter(Boolean).map(esc).join(', '));
  }
  const s = esc(stn(e.s)),
    kind = TYPES()[e.type] || e.type,
    own = place(e.name);
  return b(
    `<span class="ds">${IC.pin}</span>`,
    esc(own),
    `${own != e.name ? esc(e.name) + ', ' : ''}${esc(kind)}, ${!e.far && e.walk <= 35 ? t('{n} min walk to {place}', { n: e.walk, place: s }) : t('{far} from {place}', { far: far(e.m), place: s })}`,
  );
};
export function suggest() {
  const f = $(st.act),
    q = st.wait == st.act ? '' : f.value.trim(),
    o = st[st.act == 'from' ? 'to' : 'from'],
    fresh = st[st.act] && q == nameOf(st[st.act]);
  st.sug =
    q && !fresh
      ? P.search(q, phone() ? 6 : 7)
      : [
          ...(st.act == 'from' && canLocate() ? [{ me: 1 }] : []),
          ...POP.map((k) => ({ kind: 'station', s: P.byId[k], name: P.byId[k].name })),
        ].filter((e) => !o || e.name != o.name);
  if (st.hi >= st.sug.length) st.hi = -1;
  $('out').innerHTML = st.sug.length
    ? `<div class="list" role="listbox" id="sug" aria-label="${t('Suggestions')}">${st.sug.map(rowOf).join('')}</div>`
    : `<p class="note">${t('Nothing found for “{q}”. Try a station or an area.', { q: esc(q) })}</p>`;
  for (const k of ['from', 'to']) {
    $(k).setAttribute('aria-expanded', k == st.act);
    $(k).removeAttribute('aria-activedescendant');
  }
  if (st.hi >= 0) f.setAttribute('aria-activedescendant', 'o' + st.hi);
}
export const choose = (which, e) => {
  if (!e.me) return set(which, e.kind == 'station' ? ofStation(e.s) : ofPlace(e));
  fromHere(which);
};
const otherOf = (k) => (k == 'from' ? 'to' : 'from');
/* starts the trip where the person is. That can take some seconds. Typing or choosing something else in this field ends the waiting
   (st.wait), touching the map does not */
let asked = 0;
export const fromHere = async (which) => {
  const id = ++asked,
    f = $(which);
  st.wait = which;
  f.value = t('Finding you…');
  if (document.activeElement == f) f.select();
  const p = await locate();
  if (id != asked || st.wait != which) return;
  st.wait = null;
  f.value = st[which] ? nameOf(st[which]) : '';
  if (st.v != 'home' && st.v != 'trip') return; // on another screen by now
  const typing = st.act == otherOf(which);
  if (p.x === undefined) return typing ? toast(p.why) : say(p.why);
  const o = { name: 'My location', me: 1, place: 1, x: p.x, z: p.z, type: 'You' };
  if (st.act == which || st[otherOf(which)]) return set(which, o);
  st[which] = o; // the other end is still open: somebody chooses it right now, or looks around on the map
  f.value = nameOf(o);
  show(st.v);
};
export const set = (which, o) => {
  const other = otherOf(which);
  if (st.wait == which) st.wait = null;
  st[which] = o;
  $(which).value = o ? nameOf(o) : '';
  st.hi = -1;
  if (st.from && st.to) {
    st.act = null;
    document.activeElement?.blur?.();
    return find();
  }
  if (st.wait == other) {
    st.act = null; // that one is on its way
    document.activeElement?.blur?.();
  }
  show('home');
  if (o && st.wait != other) $(other).focus();
};

/* ---------- typing ---------- */
export function makeSearch() {
  for (const k of ['from', 'to']) {
    const f = $(k);
    let fresh = 0; // a click right after the focus would put the cursor in the old text
    f.addEventListener('focus', () => {
      st.act = k;
      st.hi = -1;
      f.select();
      fresh = 1;
      show(st.v);
    });
    f.addEventListener('click', () => {
      if (fresh && f.selectionStart == f.selectionEnd) f.select();
      fresh = 0;
    });
    f.addEventListener('input', () => {
      fresh = 0;
      if (st.wait == k) st.wait = null;
      st.hi = f.value.trim() ? 0 : -1;
      if (!f.value) {
        st[k] = null;
        st.res = null;
      }
      if (st.act == k) return suggest();
      st.act = k; // a message had closed the list, but the field was not left
      show(st.v);
    });
    f.addEventListener('keydown', (e) => {
      const n = st.sug.length;
      if (e.key == 'ArrowDown' || e.key == 'ArrowUp') {
        e.preventDefault();
        st.hi = n ? (st.hi + (e.key == 'ArrowDown' ? 1 : n + (st.hi < 0 ? 0 : -1))) % n : -1;
        suggest();
        $('o' + st.hi)?.scrollIntoView({ block: 'nearest' });
      } else if (e.key == 'Enter' && !e.isComposing) {
        e.preventDefault();
        if (st.sug[st.hi]) choose(k, st.sug[st.hi]);
        else if (st[k] && f.value.trim() == nameOf(st[k])) set(k, st[k]); // nothing was typed: the choice stays
      } else if (e.key == 'Escape') {
        e.stopPropagation();
        st.act = st.wait = null;
        f.blur();
        show(st.res ? 'trip' : 'home');
      }
    });
    $('x' + k).onclick = () => {
      st[k] = st.res = null;
      if (st.wait == k) st.wait = null;
      f.value = '';
      show('home');
      f.focus();
    };
  }
  $('swap').onclick = () => {
    [st.from, st.to] = [st.to, st.from];
    st.act = st.wait = null;
    if (st.from && st.to) find();
    else show('home');
  };
}

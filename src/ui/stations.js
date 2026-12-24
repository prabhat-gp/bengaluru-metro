/* Stations: the list by line, the board of one station, and a single train. */
import { N, P, S, M, st } from '../state.js';
import { t, tn, stn } from '../i18n/index.js';
import { esc } from './base.js';
import { IC } from './icons.js';
import { clk, dur, away, badge, badges, colour, lineName } from './format.js';
import { exList } from './exits.js';
import { cityTime } from './when.js';

export const head = (title, sub = '') =>
  `<div class="hd"><button data-a="back" aria-label="${t('Back')}">${IC.back}</button><div>${title}${sub}</div></div>`;

/* ---------- pick a line, or type a name ---------- */
export const rowsOf = (q) => {
  const k = q.trim();
  if (!k) {
    const soon = N.fut.findIndex((f) => f.k == 'BLUE');
    return (
      Object.entries(N.lines)
        .map(([id, l]) => {
          const on = st.line == id,
            L = l.st.map((i) => S[i]);
          return `<div class="ln" style="--c:${l.c}"><button class="lh" data-ln="${id}" aria-expanded="${on}">${badge(id, 'l')}<span><b>${lineName(id)}</b><small>${t('{a} to {b}', { a: esc(stn(L[0])), b: esc(stn(L.at(-1))) })}, ${tn('{n} station', '{n} stations', L.length)}</small></span>${IC.down}</button>${
            on
              ? `<ol>${L.map((s) => `<li><button data-stn="${s.i}"><span>${esc(stn(s))}</span>${s.lines.length > 1 ? badges(s.lines.filter((x) => x != id)) : ''}</button></li>`).join('')}</ol>`
              : ''
          }</div>`;
        })
        .join('') +
      `<div class="ln"><button class="lh soon" data-fut="${soon}">${badge('BLUE', 'l')}<span><b>${lineName('BLUE')}</b><small>${t('Not open yet, first part planned for {year}', { year: N.fut[soon].year })}</small></span>${IC.chev}</button></div>`
    );
  }
  const l = P.search(k, 60)
    .filter((e) => e.kind == 'station')
    .slice(0, 9);
  return l.length
    ? l
        .map(
          (e) =>
            `<button class="row" data-stn="${e.s.i}">${badges(e.s.lines)}<span><b>${esc(stn(e.s))}</b><small>${esc(stn(e.s) == e.s.name ? e.s.kn : e.s.name)}</small></span></button>`,
        )
        .join('')
    : `<p class="note">${t('No station called “{q}”.', { q: esc(k) })}</p>`;
};
export const listHtml = () =>
  `<h2>${t('Stations')}</h2><div class="f" data-peek><label for="q">${t('Find')}</label><input id="q" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="${t('Station name')}"></div><div id="sl">${rowsOf(st.q)}</div>`;

/* ---------- the board of a station ---------- */
// "now, 8, 11 min", or a clock time when the next one is more than an hour and a half away
const times = (l, s) => {
  const q = l
    .filter((d) => d - s < 5400)
    .slice(0, 3)
    .map((d) => d - s);
  if (!q.length) return clk(l[0]);
  if (q.length == 1) return away(q[0]);
  return t('{n} min', { n: q.map((x) => (x < 45 ? t('now') : Math.max(1, Math.floor(x / 60)))).join(', ') });
};
export const boardHtml = () => {
  const s = S[st.stn],
    n = cityTime(),
    g = P.directions(s.i, n.day, n.t),
    lv = M?.spot[s.i]?.[0][1] ?? (s.ug ? -1 : 1),
    own = stn(s),
    sub = own == s.name ? (s.full != s.name ? s.full : '') : s.name;
  return (
    head(
      `<h2>${esc(own)}</h2>`,
      `<p class="kn">${esc(own == s.name ? s.kn : sub)}</p><p class="m">${own == s.name && sub ? esc(sub) + '. ' : ''}${lv < 0 ? t('Underground') : t('Elevated')}</p>`,
    ) +
    `<div class="bs" data-peek><button class="btn o" data-a="fromhere">${t('From here')}</button><button class="btn" data-a="tohere">${t('To here')}</button></div><div>${
      g
        .map(
          (d) =>
            `<div class="bd">${badge(d.line)}<b>${esc(stn(d.to))}</b><b class="n">${times(d.deps, n.t)}</b><small class="n">${t('Platform {a}, last train {time}', { a: esc(d.pf), time: clk(d.last) })}</small>${d.short
              .filter((q) => q.deps[0] - n.t < 2700)
              .slice(0, 2)
              .map(
                (q) =>
                  `<small class="n sh"><span>${t('Only to {place}', { place: esc(stn(q.to)) })}${q.pf != d.pf ? ', ' + t('platform {a}', { a: esc(q.pf) }) : ''}</span><span>${times(q.deps, n.t)}</span></small>`,
              )
              .join('')}</div>`,
        )
        .join('') || noMore(s.i, n.day + 1)
    }</div><h3>${t('Exits')}</h3>${exList(s)}`
  );
};

const noMore = (i, day) => {
  const [q] = P.board(i, day, 0, 1).next;
  return q ? `<p class="note">${t('No more trains today. The first one tomorrow is at {time}.', { time: clk(q.dep) })}</p>` : '';
};

/* ---------- one train ---------- */
export const viewSwitch = (on) =>
  `<div class="sg" data-peek role="group" aria-label="${t('View')}"><button data-cab="0" aria-pressed="${!on}">${t('Outside')}</button><button data-cab="1" aria-pressed="${!!on}">${t('Driver’s view')}</button></div>`;
export const trainHtml = () => {
  const i = M.trainInfo(st.train),
    p = st.train.tr.p,
    s0 = st.train.tr.t0 - st.train.off,
    next = i.eta < 60 ? t('under a minute') : dur(i.eta);
  return (
    head(`<h2>${t('To {place}', { place: esc(stn(i.to)) })}</h2>`, `<p class="lnm">${badge(i.line)}${lineName(i.line)}</p>`) +
    `<p>${i.at ? t('At {place}', { place: `<b>${esc(stn(i.at))}</b>` }) : t('Next: {place} in {time}', { place: `<b>${esc(stn(i.next))}</b>`, time: next })}${i.under ? '. ' + t('Underground here.') : ''}</p>${viewSwitch(M.cabin)}<ol class="st" style="--c:${colour(i.line)}">${p.s
      .slice(i.i, i.i + 7)
      .map(
        (s, k) => `<li><button data-stn="${s}">${esc(stn(S[s]))}</button><span class="n">${clk(s0 + p.a[i.i + k])}</span></li>`,
      )
      .join('')}</ol>`
  );
};

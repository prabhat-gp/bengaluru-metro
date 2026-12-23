/* Future lines: the list by year, and a card for each line with its stations, how far the work is and when it should open. */
import { N, st } from '../state.js';
import { t, tn, futStn, locale } from '../i18n/index.js';
import { esc } from './base.js';
import { IC } from './icons.js';
import { badge, lineName, colour } from './format.js';
import { head } from './stations.js';

const YEARS = [0, 2027, 2028, 2039];
const yearName = (y) => (y == 0 ? t('Today') : y > 2029 ? t('2030s') : String(y));
const stage = () => ['', t('Planned'), t('Approved'), t('Building'), t('Testing'), t('Open')];
const opens = (f) =>
  f.open[1] == 'mid'
    ? t('mid-{year}', { year: f.open[0] })
    : f.open[1] == 'start'
      ? t('early {year}', { year: f.open[0] })
      : String(f.open[0]);
const day = (iso) =>
  new Date(iso + 'T00:00:00Z').toLocaleDateString(locale(), { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
const km = (f) => t('{n} km', { n: f.km });
const span = (f) => t('{a} to {b}', { a: esc(futStn(f.a)), b: esc(futStn(f.b)) });

// what was reported last about each part, and where. Looked up on 23 December 2026
const NEWS = () => ({
  pink: t(
    'All of it runs underground. Trains have been tested there since 5 December 2026. In October the stations were 90% finished.',
  ),
  blueA: t('Test trains have been running from KR Pura since 24 November 2026.'),
  blueB: t('Airport to Hebbala is planned for the end of 2027, and Hebbala to KR Pura for early 2028.'),
  phase3: t(
    'The central government approved it in August 2024. Buildings in the way are being cleared. Work on the line itself has not started.',
  ),
  red: t('The state approved it in December 2024. The central government has not decided yet.'),
});
const BMRCL = ['BMRCL, 22 Oct 2026', 'https://nammaward.in/wardpulse/metro-review-seeks-faster-work-and-restored-road-space'];
const SOURCES = {
  pink: [BMRCL, ['bengalurumetro.in', 'https://bengalurumetro.in/bangalore-metro-pink-line.html']],
  blueA: [BMRCL, ['bengalurumetro.in', 'https://bengalurumetro.in/bangalore-metro-blue-line.html']],
  blueB: [BMRCL],
  phase3: [
    [
      'Deccan Herald',
      'https://www.deccanherald.com/india/karnataka/bengaluru/japan-to-lend-rs-6100-crore-for-namma-metros-phase-3-project-deadline-pushed-to-april-2032-3943140',
    ],
    ['mypropertypoint.com', 'https://mypropertypoint.com/blog/namma-metro-phase-3-stations-list-orange-line-2026'],
  ],
  red: [
    ['trak.in', 'https://trak.in/stories/namma-metros-hebbal-sarjapur-corridor-delayed-to-april-2033/'],
    ['News First', 'https://newsfirstprime.com/bengaluru/no-timeline-yet-for-namma-metro-red-line-approval-says-centre-12208029'],
  ],
};

export const futureHtml = () => {
  const l = N.fut.map((f, i) => ({ ...f, i })).filter((f) => f.year <= st.year),
    lines = Object.entries(N.lines),
    open = lines.reduce((a, [, l]) => a + l.st.length, 0) - 3; // three stations are on two lines
  return `<h2>${t('Future lines')}</h2><div class="sg" data-peek role="group" aria-label="${t('Year')}">${YEARS.map((y) => `<button data-y="${y}" aria-pressed="${y == st.year}">${yearName(y)}</button>`).join('')}</div><div class="list">${
    st.year
      ? l
          .map(
            (f) =>
              `<button class="row" data-fut="${f.i}">${badge(f.k, 'l')}<span><b>${span(f)}</b><small class="n">${tn('{n} station', '{n} stations', f.n)}, ${km(f)}</small></span><span class="n yr">${opens(f)}</span>${IC.chev}</button>`,
          )
          .join('')
      : lines
          .map(
            ([k, l]) =>
              `<div class="row no">${badge(k, 'l')}<span><b>${lineName(k)}</b></span><span class="n yr">${tn('{n} station', '{n} stations', l.st.length)}</span></div>`,
          )
          .join('')
  }</div><p class="m">${st.year ? t('These are official targets. Dates have slipped before.') : t('{n} stations are open. Three of them join two lines.', { n: open })}</p>`;
};

// the lines a planned station will join: open ones, and others being planned
const joins = (f, name) => {
  const l = new Set();
  for (const k in N.lines) if (N.lines[k].st.some((i) => N.st[i][1] == name)) l.add(k);
  for (const g of N.fut) if (g.k != f.k && g.st.some((s) => s[0] == name)) l.add(g.k);
  return [...l];
};
export const lineHtml = () => {
  const f = N.fut[st.fut],
    names = stage();
  return `${head(`<h2>${lineName(f.k)}</h2>`, `<p class="m">${span(f)}</p>`)}
    <div class="op" data-peek>${badge(f.k, 'l')}<p><small>${f.stage < 3 ? t('Target for opening') : t('Planned to open')}</small><b>${opens(f)}</b></p></div>
    <ol class="stg" style="--c:${colour(f.k)}" aria-label="${t('How far it is')}">${[1, 2, 3, 4, 5]
      .map(
        (i) =>
          `<li class="${i < f.stage ? 'ok' : i == f.stage ? 'on' : ''}"${i == f.stage ? ' aria-current="step"' : ''}><i></i>${names[i]}</li>`,
      )
      .join('')}</ol>
    ${f.done ? `<div class="dn"><div class="pb"><i style="width:${f.done}%;--c:${colour(f.k)}"></i></div><small class="n">${t('{n}% built, {date}', { n: f.done, date: day(f.asof) })}</small></div>` : ''}
    <p>${NEWS()[f.news]}</p>
    <h3>${tn('{n} station', '{n} stations', f.n)}, ${km(f)}</h3>
    <div class="ln" style="--c:${colour(f.k)}"><ol class="fu">${f.st
      .map(
        (s, i) =>
          `<li><button data-fst="${i}"><span>${esc(futStn(s[0]))}</span>${joins(f, s[0])
            .map((k) => badge(k))
            .join('')}</button></li>`,
      )
      .join('')}</ol></div>
    <p class="m">${t('Sources')}: ${SOURCES[f.news].map(([n, u]) => `<a href="${u}" target="_blank" rel="noopener">${n}</a>`).join(', ')}</p>`;
};

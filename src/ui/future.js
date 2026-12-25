import { network, state } from '../state.js';
import { t, tn, futureStationName, locale } from '../i18n/index.js';
import { esc } from './base.js';
import { icons } from './icons.js';
import { badge, lineName, lineColour } from './format.js';
import { pageHead } from './stations.js';

const YEARS = [0, 2027, 2028, 2039],
  BUILDING = 3; // the stage from which an opening date is more than a target

// as reported on 23 December 2026
const news = () => ({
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

const yearName = (year) => (year == 0 ? t('Today') : year > 2029 ? t('2030s') : String(year));
const openingText = ({ open: [year, part] }) => {
  if (part == 'mid') return t('mid-{year}', { year });
  return part == 'start' ? t('early {year}', { year }) : String(year);
};
const dateText = (iso) => {
  const options = { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' };
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale(), options);
};
const stationCount = (count) => tn('{n} station', '{n} stations', count);
const lengthText = (line) => t('{n} km', { n: line.km });
const spanText = (line) => t('{a} to {b}', { a: esc(futureStationName(line.a)), b: esc(futureStationName(line.b)) });

const openLineRow = ([id, line]) =>
  `<div class="row static">${badge(id, 'large')}<span><b>${lineName(id)}</b></span>` +
  `<span class="digits year">${stationCount(line.st.length)}</span></div>`;
const futureLineRow = (line, index) =>
  `<button class="row" data-future="${index}">${badge(line.k, 'large')}<span><b>${spanText(line)}</b>` +
  `<small class="digits">${stationCount(line.n)}, ${lengthText(line)}</small></span>` +
  `<span class="digits year">${openingText(line)}</span>${icons.chev}</button>`;
export const futureListHtml = () => {
  const year = state.futureYear,
    years = YEARS.map((y) => `<button data-year="${y}" aria-pressed="${y == year}">${yearName(y)}</button>`),
    openLines = Object.entries(network.lines),
    openCount = openLines.reduce((sum, [, line]) => sum + line.st.length, 0) - 3; // three stations are on two lines
  const rows = year
      ? network.fut.map((line, index) => (line.year <= year ? futureLineRow(line, index) : ''))
      : openLines.map(openLineRow),
    note = year
      ? t('These are official targets. Dates have slipped before.')
      : t('{n} stations are open. Three of them join two lines.', { n: openCount });
  return (
    `<h2>${t('Future lines')}</h2><div class="choice" data-peek role="group" aria-label="${t('Year')}">${years.join('')}</div>` +
    `<div class="list">${rows.join('')}</div><p class="quiet">${note}</p>`
  );
};

const stagesHtml = (line) => {
  const names = [t('Planned'), t('Approved'), t('Building'), t('Testing'), t('Open')];
  const items = names.map((name, i) => {
    const stage = i + 1,
      isNow = stage == line.stage,
      className = stage < line.stage ? 'done' : isNow ? 'current' : '';
    return `<li class="${className}"${isNow ? ' aria-current="step"' : ''}><i></i>${name}</li>`;
  });
  return `<ol class="stages" style="--colour:${lineColour(line.k)}" aria-label="${t('How far it is')}">${items.join('')}</ol>`;
};
const progressHtml = ({ k, done, asof }) => {
  if (!done) return '';
  const text = t('{n}% built, {date}', { n: done, date: dateText(asof) });
  return (
    `<div><div class="progress"><i style="width:${done}%;--colour:${lineColour(k)}"></i></div>` +
    `<small class="digits">${text}</small></div>`
  );
};
const otherLinesAt = (line, name) => {
  const isHere = network.st.findIndex((station) => station[1] == name),
    open = Object.keys(network.lines).filter((id) => network.lines[id].st.includes(isHere)),
    planned = network.fut.filter((other) => other.k != line.k && other.st.some((stop) => stop[0] == name));
  return new Set([...open, ...planned.map((other) => other.k)]);
};
export const futureLineHtml = () => {
  const line = network.fut[state.futureIndex],
    opening = line.stage < BUILDING ? t('Target for opening') : t('Planned to open'),
    sources = SOURCES[line.news].map(([name, url]) => `<a href="${url}" target="_blank" rel="noopener">${name}</a>`);
  const stops = line.st.map(([name], i) => {
    const badges = [...otherLinesAt(line, name)].map((id) => badge(id));
    return `<li><button data-future-station="${i}"><span>${esc(futureStationName(name))}</span>${badges.join('')}</button></li>`;
  });
  return (
    pageHead(`<h2>${lineName(line.k)}</h2>`, `<p class="quiet">${spanText(line)}</p>`) +
    `<div class="opening" data-peek>${badge(line.k, 'large')}<p><small>${opening}</small><b>${openingText(line)}</b></p></div>` +
    stagesHtml(line) +
    progressHtml(line) +
    `<p>${news()[line.news]}</p><h3>${stationCount(line.n)}, ${lengthText(line)}</h3>` +
    `<div class="line-stations" style="--colour:${lineColour(line.k)}"><ol class="planned">${stops.join('')}</ol></div>` +
    `<p class="quiet">${t('Sources')}: ${sources.join(', ')}</p>`
  );
};

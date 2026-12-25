import { t } from '../i18n/index.js';
import { icons } from './icons.js';

const link = (url, name) => `<a href="${url}" target="_blank" rel="noopener">${name}</a>`;

const credits = () =>
  [
    `Timetable: BMRCL data through ${link('https://github.com/Vonter/bmrcl-gtfs', 'Vonter/bmrcl-gtfs')}.`,
    `Exits: OpenStreetMap, ${link('https://github.com/Vonter/bmrcl-station-app', 'Bengawalk')} by Diagram Chasing (MIT),`,
    'and signs in photos on Wikimedia Commons.',
    `City buses: BMTC data through ${link('https://github.com/Vonter/bmtc-gtfs', 'Vonter/bmtc-gtfs')} (ODbL).`,
    'Road speeds: TomTom Traffic Index 2025.',
    `Map data © ${link('https://www.openstreetmap.org/copyright', 'OpenStreetMap contributors')},`,
    `partly through ${link('https://openfreemap.org', 'OpenFreeMap')} and OpenMapTiles,`,
    'and Overture Maps Foundation including Google Open Buildings (CC BY 4.0) and Microsoft building footprints, under ODbL.',
    'Building heights: GHSL by the European Commission, JRC (CC BY 4.0).',
    `Green areas from afar: ${link('https://s2maps.eu', 'Sentinel-2 cloudless')} by EOX IT Services GmbH`,
    '(contains modified Copernicus Sentinel data 2016 and 2017), CC BY 4.0.',
    'Fonts: Anek by Ek Type. 3D: three.js.',
  ].join(' ');

const p = (text) => `<p>${text}</p>`;
const fact = (icon, title, text) => `<li>${icons[icon]}<div><b>${title}</b>${p(text)}</div></li>`;
const fold = (title, ...paragraphs) => `<details><summary>${title}${icons.down}</summary>${paragraphs.map(p).join('')}</details>`;

export const aboutHtml = () =>
  `<div class="dialog-head"><h2>${t('About this app')}</h2>` +
  `<button data-action="closeAbout" aria-label="${t('Close')}">${icons.x}</button></div>` +
  `<p class="lead">${t('Plan a metro trip in Bengaluru and see it in 3D: which train, which platform, where to change and which exit to take.')}</p>` +
  '<ul class="facts">' +
  fact(
    'time',
    t('Trains follow the timetable'),
    t('They are not tracked live. BMRCL shares no live positions, so a late train doesn’t show here.'),
  ) +
  fact('out', t('Exits come from maps and station signs'), t('A closed exit would not be known here.')) +
  fact('me', t('Your location stays on your device'), t('It is only passed on if you open your way in Google Maps.')) +
  fact(
    'web',
    t('Visits are counted'),
    t(
      'Microsoft Clarity counts visits and taps, with a cookie. It can see which trip is open, but not what you type or where you are on the map.',
    ),
  ) +
  fact(
    'all',
    t('Works without internet after the first visit'),
    t('For a bigger map on a phone, open the Share menu of the browser and choose “Add to Home Screen”.'),
  ) +
  '</ul><div class="folds">' +
  fold(
    t('How a trip is chosen'),
    t(
      'Every station near both ends is compared, over one, two or more lines. The best mix of time, price, walking and changes comes first, and other good ways are listed under it. A bus or an auto only covers the way between a station and your door.',
    ),
  ) +
  fold(
    t('What is estimated'),
    t(
      'Changing trains is counted as 3 minutes, 4 at Majestic, or 1 on the same platform. Getting between the street and the platform is counted as 2.',
    ),
    t('The best exit is the one with the shortest walk on the map, unless a sign names your place.'),
    t(
      'Bus and auto times are averages for the hour, and auto fares follow the official rate. Building heights, wall colours, trees, street traffic and the people on the platforms are made up to look right. Opening years of new lines are official targets.',
    ),
  ) +
  fold(
    t('Sources'),
    t(
      'Trains, fares, platforms and first and last trains come from the published metro timetable. Streets, buildings, lakes, lines and station exits come from open map data.',
    ),
    credits(),
  ) +
  `</div><p class="quiet">${t('Map data © OpenStreetMap contributors.')} ${t('Not connected with BMRCL or BMTC.')}</p>`;

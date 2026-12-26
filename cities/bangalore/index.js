import '@fontsource-variable/anek-kannada';
import measures from './city.json';
import { METRO } from './metro.js';
import { SIGHTS } from './sights.js';

/** Everything that is only so in Bangalore: see cities/README.md */
export default {
  ...measures,
  title: 'Bengaluru metro in 3D',
  titleInScript: 'ಬೆಂಗಳೂರು ಮೆಟ್ರೊ',
  languages: [
    ['en', 'English', 'A'],
    ['kn', 'ಕನ್ನಡ', 'ಕ'],
    ['hi', 'हिन्दी', 'अ'],
  ],
  script: { family: 'Kannada', letter: 'ಕ' },
  metro: METRO,
  // the flight at the start of a visit, for landscape and portrait screens, and what is shown where it cannot play
  film: Object.fromEntries(
    ['day', 'dusk', 'night'].map((sky) => [
      sky,
      {
        wide: new URL(`./film/${sky}-wide.mp4`, import.meta.url).href,
        tall: new URL(`./film/${sky}-tall.mp4`, import.meta.url).href,
      },
    ]),
  ),
  opening: Object.fromEntries(
    ['day', 'dusk', 'night'].map((sky) => [sky, new URL(`./pictures/${sky}.webp`, import.meta.url).href]),
  ),
  busStop: { roof: '#1f4e9c', frame: '#8d9296', poster: '#e4d9b8' },
  shops: {
    font: '"Anek Kannada Variable","Noto Sans Kannada",sans-serif',
    // in the order of INSIDES in textures/facades.js
    words: [
      ['ಬೇಕರಿ', 'BAKERY'],
      ['ಮೆಡಿಕಲ್ಸ್', 'MEDICALS'],
      ['ಹೋಟೆಲ್', 'HOTEL'],
      ['ಸಿಲ್ಕ್ಸ್', 'SILKS'],
      ['ಮೊಬೈಲ್', 'MOBILES'],
      ['ಚಾಟ್ಸ್', 'CHATS'],
      ['ಸ್ಟೋರ್ಸ್', 'STORES'],
      ['ಕಾಫಿ', 'COFFEE'],
    ],
  },
  hasAirport: true,
  sights: SIGHTS,
  credits: [
    'Timetable: BMRCL data through [Vonter/bmrcl-gtfs](https://github.com/Vonter/bmrcl-gtfs).',
    'Exits: OpenStreetMap, [Bengawalk](https://github.com/Vonter/bmrcl-station-app) by Diagram Chasing (MIT),',
    'and signs in photos on Wikimedia Commons.',
    'City buses: BMTC data through [Vonter/bmtc-gtfs](https://github.com/Vonter/bmtc-gtfs) (ODbL).',
    'Road speeds: TomTom Traffic Index 2025.',
    'Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright),',
    'partly through [OpenFreeMap](https://openfreemap.org) and OpenMapTiles,',
    'and Overture Maps Foundation including Google Open Buildings (CC BY 4.0) and Microsoft building footprints, under ODbL.',
    'Building heights: GHSL by the European Commission, JRC (CC BY 4.0).',
    'Green areas from afar: [Sentinel-2 cloudless](https://s2maps.eu) by EOX IT Services GmbH',
    '(contains modified Copernicus Sentinel data 2016 and 2017), CC BY 4.0.',
    'Fonts: Anek by Ek Type. 3D: three.js.',
  ],
};

import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { addNames, addStations, placeName, setLang, stationName } from '../src/i18n/index.js';
import { city, onlyBangalore, planner, readJson } from './helpers.js';

const { stations, search } = planner,
  names = readJson('names.json');

// what people type, and what has to come first
const QUERIES = {
  en: {
    'church street': 'Church Street',
    airport: 'Kempegowda International Airport',
    'mg road': 'MG Road',
    majestic: 'Majestic',
    indranagar: 'Indiranagar',
    whitefeild: 'Whitefield',
    'kr puram': 'KR Pura',
    elec: 'Electronic City',
    'silk board': 'Central Silk Board',
    biec: 'Madavara',
    itpl: 'Pattandur Agrahara',
    yeshwanthpur: 'Yeshwantpur',
    jayanagr: 'Jayanagar',
    banashankri: 'Banashankari',
    iim: 'IIM Bilekahalli',
    nagasandra: 'Nagasandra',
    konankunte: 'Konanakunte Cross',
  },
  kn: {
    'ಚರ್ಚ್ ಸ್ಟ್ರೀಟ್': 'Church Street',
    ಕೋರಮಂಗಲ: 'Koramangala',
    'ವಿಮಾನ ನಿಲ್ದಾಣ': 'Kempegowda International Airport',
    ಇಸ್ಕಾನ್: 'ISKCON Temple',
    majestic: 'Majestic',
  },
  hi: {
    'चर्च स्ट्रीट': 'Church Street',
    कोरमंगला: 'Koramangala',
    एयरपोर्ट: 'Kempegowda International Airport',
    इस्कॉन: 'ISKCON Temple',
    'mg road': 'MG Road',
  },
};

globalThis.document = { documentElement: {} };
addStations(stations);
addNames(names);
planner.addNames(names);

for (const [lang, queries] of Object.entries(QUERIES).filter(([lang]) => city == 'bangalore' || lang == 'en'))
  describe(`search in ${lang}`, () => {
    before(async () => {
      await setLang(lang);
      planner.setWords(lang == 'en' ? null : { station: stationName, place: placeName });
    });

    test('what people type finds the right thing first', onlyBangalore, () => {
      const found = Object.fromEntries(Object.keys(queries).map((query) => [query, search(query)[0]?.name]));
      assert.deepEqual(found, queries);
    });

    test('every station comes first when its name is typed', () => {
      const lost = stations.filter((station) => {
        const [first] = search(stationName(station));
        return first?.kind != 'station' || first.name != station.name;
      });
      assert.deepEqual(lost.map(stationName), []);
    });

    test('every larger area is found', () => {
      const isKnown = ([, kn, , x, z, size, type]) => type == 'area' && size < 3 && kn && planner.nearest(x, z)[0].metres < 18000,
        lost = names.filter((area) => isKnown(area) && !search(placeName(area[0])).length);
      assert.deepEqual(
        lost.map(([name]) => placeName(name)),
        [],
      );
    });
  });

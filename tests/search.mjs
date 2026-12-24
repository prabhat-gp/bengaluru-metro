/* The search in three scripts: every station and well-known place has to be found by its name in that language.
   node tests/search.mjs */
import { readFileSync } from 'node:fs';
import { makePlanner } from '../src/core/planner.js';
import { setLang, stn, place, addNames, addStations } from '../src/i18n/index.js';

globalThis.document = { documentElement: {} };
const read = (f) => JSON.parse(readFileSync(new URL('../public/data/' + f, import.meta.url)));
const N = read('net.json'),
  names = read('names.json');
const P = makePlanner(N, read('buses.json'));
addStations(P.S);
addNames(names);
P.addNames(names);
let bad = 0;
for (const l of ['en', 'kn', 'hi']) {
  await setLang(l);
  P.setWords(l == 'en' ? null : { station: stn, place });
  const miss = P.S.filter((s) => {
    const r = P.search(stn(s));
    return r[0]?.s?.i !== s.i && !(r[0]?.kind == 'station' && r[0].name == s.name);
  });
  const areas = names.filter((n) => n[6] == 'area' && n[5] < 3 && n[1]);
  const lost = areas.filter((n) => P.nearest(n[3], n[4])[0].m < 18000 && !P.search(place(n[0])).length); // the list has nothing farther out
  const known = [
    ['en', 'church street', 'Church Street'],
    ['kn', 'ಚರ್ಚ್ ಸ್ಟ್ರೀಟ್', 'Church Street'],
    ['hi', 'चर्च स्ट्रीट', 'Church Street'],
    ['kn', 'ಕೋರಮಂಗಲ', 'Koramangala'],
    ['hi', 'कोरमंगला', 'Koramangala'],
    ['hi', 'एयरपोर्ट', 'Kempegowda International Airport'],
    ['kn', 'ವಿಮಾನ ನಿಲ್ದಾಣ', 'Kempegowda International Airport'],
    ['en', 'airport', 'Kempegowda International Airport'],
    ['hi', 'इस्कॉन', 'ISKCON Temple'],
    ['kn', 'ಇಸ್ಕಾನ್', 'ISKCON Temple'],
    ['hi', 'mg road', 'MG Road'],
    ['kn', 'majestic', 'Majestic'],
  ]
    .filter((q) => q[0] == l)
    .map(([, q, want]) => [q, P.search(q)[0]?.name, want])
    .filter((q) => q[1] != q[2]);
  console.log(
    l,
    'stations not first:',
    miss.map((s) => stn(s)).join(', ') || 'none',
    '| areas not found:',
    lost.length,
    lost
      .slice(0, 12)
      .map((n) => place(n[0]))
      .join(', '),
    '| wrong:',
    JSON.stringify(known),
  );
  bad += miss.length + lost.length + known.length;
}
process.exit(bad ? 1 : 0);

// The English text is the key, so only Kannada and Hindi have a file
let dictionary = null;
export let lang = 'en';
export const LANGS = [
  ['en', 'English', 'A'],
  ['kn', 'ಕನ್ನಡ', 'ಕ'],
  ['hi', 'हिन्दी', 'अ'],
];

const fill = (text, values) => (values ? text.replace(/\{(\w+)\}/g, (match, key) => values[key] ?? match) : text);
export const t = (text, values) => fill(dictionary?.words[text] ?? text, values);
export const tn = (one, many, n, values) => t(n == 1 ? one : many, { n, ...values });

let placeNames = new Map(); // English name -> [Kannada, Hindi]
export const addNames = (list) => {
  placeNames = new Map(
    list.filter((entry) => entry[1] || entry[2]).map((entry) => [entry[0].toLowerCase(), [entry[1], entry[2]]]),
  );
};
const stationCodes = new Map();
export const addStations = (list) => list.forEach((station) => stationCodes.set(station.name.toLowerCase(), station.id));

export const stationName = (station) => dictionary?.stations[station.id] || station.name;
export const futureStationName = (name) =>
  dictionary?.future[name] ||
  (stationCodes.has(name.toLowerCase()) && dictionary?.stations[stationCodes.get(name.toLowerCase())]) ||
  name;
export const placeName = (name) => {
  if (!dictionary) return name;
  const key = name.toLowerCase();
  return (
    dictionary.places[name] ||
    (stationCodes.has(key) && dictionary.stations[stationCodes.get(key)]) ||
    placeNames.get(key)?.[lang == 'kn' ? 0 : 1] ||
    dictionary.future[name] ||
    name
  );
};
export const signText = (text) => (dictionary ? text.split('/').map(placeName).join('/') : text);
export const locale = () => ({ en: 'en-IN', kn: 'kn-IN', hi: 'hi-IN' })[lang];

let lastRequest = 0;
// resolves to false when another language was asked for meanwhile
export async function setLang(code) {
  if (!LANGS.some((known) => known[0] == code)) code = 'en';
  const id = ++lastRequest,
    loaded = code == 'kn' ? (await import('./kn.js')).default : code == 'hi' ? (await import('./hi.js')).default : null;
  if (id != lastRequest) return false;
  dictionary = loaded;
  lang = code;
  document.documentElement.lang = code;
  return true;
}

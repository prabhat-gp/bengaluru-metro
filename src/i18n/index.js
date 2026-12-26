import { CITY } from '../core/city.js';

// The English text is the key. Kannada, Telugu, Marathi and Hindi have a file here where there is one; a city may change single texts
const FILES = { kn: () => import('./kn.js'), hi: () => import('./hi.js') };
let dictionary = null;
export let lang = 'en';
export const LANGS = CITY.languages;

const fill = (text, values) => (values ? text.replace(/\{(\w+)\}/g, (match, key) => values[key] ?? match) : text);
export const t = (text, values) => fill(CITY.words?.[lang]?.[text] ?? dictionary?.words[text] ?? text, values);
export const tn = (one, many, n, values) => t(n == 1 ? one : many, { n, ...values });

let placeNames = new Map(); // English name -> [Kannada, Hindi]
export const addNames = (list) => {
  placeNames = new Map(
    list.filter((entry) => entry[1] || entry[2]).map((entry) => [entry[0].toLowerCase(), [entry[1], entry[2]]]),
  );
};
const stationCodes = new Map();
export const addStations = (list) => list.forEach((station) => stationCodes.set(station.name.toLowerCase(), station.id));

export const stationName = (station) =>
  dictionary?.stations[station.id] || (lang == 'hi' ? station.hi : lang != 'en' && station.kn) || station.name;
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
    placeNames.get(key)?.[lang == 'hi' ? 1 : 0] ||
    dictionary.future[name] ||
    name
  );
};
export const signText = (text) => (dictionary ? text.split('/').map(placeName).join('/') : text);
export const locale = () => `${lang}-IN`;

let lastRequest = 0;
// resolves to false when another language was asked for meanwhile
export async function setLang(code) {
  if (!LANGS.some((known) => known[0] == code)) code = 'en';
  const id = ++lastRequest,
    file = FILES[code] && (await FILES[code]()).default,
    // the names of stations and places in these files are those of Bangalore
    loaded = file && (CITY.id == 'bangalore' ? file : { ...file, stations: {}, future: {}, places: {} });
  if (id != lastRequest) return false;
  dictionary = loaded ?? null;
  lang = code;
  document.documentElement.lang = code;
  return true;
}

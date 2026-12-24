/* Three languages. The English text itself is the key, so English needs no file; Kannada and Hindi are fetched when they are chosen. */
let dict = null;
export let lang = 'en';
export const LANGS = [
  ['en', 'English', 'A'],
  ['kn', 'ಕನ್ನಡ', 'ಕ'],
  ['hi', 'हिन्दी', 'अ'],
];

const fill = (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m) : s);
export const t = (s, v) => fill(dict?.words[s] ?? s, v);
// one and many: tn('{n} stop', '{n} stops', 3)
export const tn = (one, many, n, v) => t(n == 1 ? one : many, { n, ...v });

/* ---------- names ---------- */
let known = new Map(); // English name of an area, lake or park -> [Kannada, Hindi]
export const addNames = (list) => {
  known = new Map(list.filter((n) => n[1] || n[2]).map((n) => [n[0].toLowerCase(), [n[1], n[2]]]));
};
const byName = new Map(); // English name of a station -> its code
export const addStations = (S) => S.forEach((s) => byName.set(s.name.toLowerCase(), s.id));

export const stn = (s) => dict?.stations[s.id] || s.name;
export const futStn = (name) =>
  dict?.future[name] || (byName.has(name.toLowerCase()) && dict?.stations[byName.get(name.toLowerCase())]) || name;
// any name on the map or on a sign: a station, an area, or a landmark
export const place = (name) => {
  if (!dict) return name;
  const k = name.toLowerCase();
  return (
    dict.places[name] ||
    (byName.has(k) && dict.stations[byName.get(k)]) ||
    known.get(k)?.[lang == 'kn' ? 0 : 1] ||
    dict.future[name] ||
    name
  );
};
// "Vidhana Soudha/Indian Express": what a sign says, part by part
export const sign = (text) => (dict ? text.split('/').map(place).join('/') : text);
export const locale = () => ({ en: 'en-IN', kn: 'kn-IN', hi: 'hi-IN' })[lang];

let asked = 0;
// answers whether it is the one that was asked for last. Fails, and changes nothing, when its file doesn't load
export async function setLang(l) {
  if (!LANGS.some((q) => q[0] == l)) l = 'en';
  const id = ++asked,
    d = l == 'kn' ? (await import('./kn.js')).default : l == 'hi' ? (await import('./hi.js')).default : null;
  if (id != asked) return false;
  dict = d;
  lang = l;
  document.documentElement.lang = l;
  return true;
}

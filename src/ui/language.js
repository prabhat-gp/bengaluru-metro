import { planner, scene, state } from '../state.js';
import { t, lang, LANGS, setLang, stationName, futureStationName, placeName } from '../i18n/index.js';
import { $, remember, replaceAddress } from './base.js';
import { aboutHtml } from './about.js';
import { showMessage, showView } from './view.js';
import { drawRide } from './ride.js';
import { tick } from './live.js';
import { drawFlatMap, drawFlatRoute } from './flat-map.js';

/** Fills in the texts of index.html */
export const applyLanguage = () => {
  const all = (name) => document.querySelectorAll(`[data-${name}]`);
  for (const element of all('t')) element.textContent = t(element.dataset.t);
  for (const element of all('l')) element.setAttribute('aria-label', t(element.dataset.l));
  for (const element of all('h')) element.title = t(element.dataset.h);
  for (const element of all('p')) element.placeholder = t(element.dataset.p);
  $('lang').querySelector('b').textContent = LANGS.find(([code]) => code == lang)[2];
  $('about').querySelector('.in').innerHTML = aboutHtml();
  document.title = t('Bengaluru metro in 3D');
  planner.setWords(lang == 'en' ? null : { station: stationName, place: placeName });
};

export const nameMapLabels = async () => {
  if (!scene) return;
  if (document.fonts && lang != 'en') {
    const [family, letter] = lang == 'kn' ? ['Kannada', 'ಕ'] : ['Devanagari', 'अ'],
      font = document.fonts.load(`600 13px "Anek ${family} Variable"`, letter).catch(() => {});
    await Promise.race([font, new Promise((resolve) => setTimeout(resolve, 1500))]);
    font.then(() => scene?.renameLabels()); // label widths change with the font
  }
  scene?.renameLabels({
    station: stationName,
    place: (name) => placeName(name),
    futureStation: (name) => futureStationName(name),
    side: (name) => t(name),
    yourTrain: () => t('Your train'),
  });
};

export const showLanguages = (visible) => {
  $('langs').hidden = !visible;
  $('lang').setAttribute('aria-expanded', visible);
  if (!visible) return;
  const buttons = LANGS.map(
    ([code, name]) => `<button data-lang="${code}" lang="${code}" aria-pressed="${code == lang}">${name}</button>`,
  );
  $('langs').innerHTML = `<div class="sg col" role="group" aria-label="${t('Language')}">${buttons.join('')}</div>`;
};
export const changeLanguage = async (code) => {
  try {
    if (!(await setLang(code))) return; // a newer choice won
  } catch {
    return showMessage(t('This language didn’t load. Check your connection.'));
  }
  remember('lang', lang);
  const url = new URL(location);
  if (url.searchParams.has('lang')) {
    url.searchParams.delete('lang'); // from now on the choice counts, not the link
    replaceAddress(url);
  }
  applyLanguage();
  nameMapLabels();
  if (!scene) {
    drawFlatMap();
    drawFlatRoute();
  }
  if (state.ride) drawRide();
  else showView(state.view, state.view != 'trip');
  tick();
};

import { CITY } from '../core/city.js';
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
  for (const element of all('text')) element.textContent = t(element.dataset.text);
  for (const element of all('label')) element.setAttribute('aria-label', t(element.dataset.label));
  for (const element of all('hint')) element.title = t(element.dataset.hint);
  for (const element of all('placeholder')) element.placeholder = t(element.dataset.placeholder);
  $('language-button').hidden = LANGS.length < 2;
  $('language-button').querySelector('b').textContent = LANGS.find(([code]) => code == lang)[2];
  $('about').querySelector('.dialog-body').innerHTML = aboutHtml();
  document.title = t(CITY.title);
  planner.setWords(lang == 'en' ? null : { station: stationName, place: placeName });
};

export const nameMapLabels = async () => {
  if (!scene) return;
  if (document.fonts && lang != 'en') {
    const { family, letter } = lang == 'hi' ? { family: 'Devanagari', letter: 'अ' } : CITY.script,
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
  $('language-popup').hidden = !visible;
  $('language-button').setAttribute('aria-expanded', visible);
  if (!visible) return;
  const buttons = LANGS.map(
    ([code, name]) => `<button data-lang="${code}" lang="${code}" aria-pressed="${code == lang}">${name}</button>`,
  );
  $('language-popup').innerHTML =
    `<div class="choice column" role="group" aria-label="${t('Language')}">${buttons.join('')}</div>`;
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

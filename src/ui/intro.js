import { CITY } from '../core/city.js';
import { lang, t } from '../i18n/index.js';
import { network, scene, state } from '../state.js';
import { esc, pause } from './base.js';
import { box, dropFilm, film, isSafari } from './opening.js';
import { layout } from './sheet.js';

// milliseconds since the page was opened
const SOONEST_VIEW = 2000,
  LATEST_END = 4900, // the app comes then. Without the city, the opening goes on behind it
  ALL_DONE = 6000;
// seconds of the film: the city may take over, and it gets slower when that is not there yet
const VIEW_FROM = 3.7,
  SLOWER_FROM = 4.1,
  SLOWER = 0.5;
const IN_THE_CITY = 1700, // milliseconds from the first look at the city until the panel comes
  HANDOVER = 420, // until the title in the city has taken over, see intro.css
  ARRIVAL = 1050,
  FADE = 450,
  SKIP = ['pointerdown', 'keydown', 'wheel'],
  FONTS = { en: 'Latin', hi: 'Devanagari' },
  LOCAL = CITY.script.family;
// all in shares of the size of the large letters
const SMALL = 0.42,
  SMALL_AT = 0.34,
  LARGE_AT = 1.25,
  STRIPE_AT = 1.96,
  STRIPE = 0.085,
  HEIGHT = 2.2,
  MARGIN = 0.25;

let intro = null; // while it plays: { end, place, words, isOpen: the city is in sight, isWaiting: only the film or picture is left }
export const isIntroOn = () => Boolean(intro);

const isLocal = () => lang != 'en' && lang != 'hi';
const titleWords = () => {
  const large = t(CITY.title);
  return { small: isLocal() ? t('Every line. Every train.') : CITY.titleInScript, large };
};
/** The title as a picture, as wide as the element it is for */
const drawTitle = ({ small, large }, width, hasStripe) => {
  const canvas = document.createElement('canvas'),
    pen = canvas.getContext('2d'),
    fontOf = (family, size) => `700 ${size}px "Anek ${family} Variable", system-ui, sans-serif`,
    fonts = [fontOf.bind(null, LOCAL), fontOf.bind(null, FONTS[lang] ?? LOCAL)];
  pen.font = fonts[1](100);
  const size = (width / (pen.measureText(large).width / 100 + MARGIN * 2)) | 0;
  canvas.width = width;
  canvas.height = Math.ceil(size * HEIGHT);
  Object.assign(pen, { fillStyle: '#fff', textAlign: 'center', textBaseline: 'middle' });
  Object.assign(pen, { shadowColor: 'rgb(8 24 48 / 0.5)', shadowBlur: size * 0.16, shadowOffsetY: size * 0.03 });
  pen.font = fonts[0](size * SMALL);
  pen.fillText(small, width / 2, size * SMALL_AT);
  pen.font = fonts[1](size);
  pen.fillText(large, width / 2, size * LARGE_AT);
  if (hasStripe) {
    const colours = Object.values(network.lines).map(({ c }) => c),
      part = (width - 2 * MARGIN * size) / colours.length;
    pen.shadowColor = 'transparent';
    colours.forEach((colour, i) => {
      pen.fillStyle = colour;
      pen.fillRect(MARGIN * size + i * part, (STRIPE_AT - STRIPE / 2) * size, part + 0.5, STRIPE * size);
    });
  }
  return canvas;
};
const loadFonts = ({ small, large }) =>
  Promise.all([
    document.fonts?.load(`700 40px "Anek ${LOCAL} Variable"`, small),
    document.fonts?.load(`700 40px "Anek ${FONTS[lang] ?? LOCAL} Variable"`, large),
  ]).catch(() => {});

/** Takes it away at once: the city is there, 3D cannot run, or the timetable is missing */
export const endIntro = () => {
  if (intro) return intro.end();
  box?.remove();
  document.body.classList.remove('intro-on');
};

/**
 * The start of every visit: a flight from the clouds to a train while the 3D city loads. Then that takes over: the title stands behind the
 * houses, and a train passes. Any tap or key ends it. Not for links to a trip or a station. Resolves when the title is ready
 */
export const playIntro = async () => {
  if (!box?.isConnected) return;
  const place = box.querySelector('.title'),
    stripe = Object.values(network.lines).map(({ c }, i) => `<i style="background:${c};--order:${i}"></i>`);
  place.innerHTML = `<div class="stripe">${stripe.join('')}</div>`;
  box.insertAdjacentHTML('beforeend', `<button type="button">${esc(t('Skip'))}</button>`);

  let watch = 0;
  // the panel and the buttons come in
  const arrive = () => {
    for (const type of SKIP) removeEventListener(type, skip, true);
    document.body.classList.replace('intro-on', 'arriving');
    scene?.title.fade();
    layout(); // the middle of the picture moves over to what the panel leaves free
    setTimeout(() => {
      document.body.classList.remove('arriving');
      layout();
    }, ARRIVAL);
  };
  const end = () => {
    if (!intro.isWaiting) arrive();
    intro = null;
    clearTimeout(tooLong);
    clearInterval(watch);
    document.body.classList.remove('waiting');
    box.classList.add('gone');
    setTimeout(() => {
      box.remove();
      dropFilm();
    }, FADE);
  };
  // the app can be used, and until the city is there the film goes on behind it, unless the flat map is needed
  const wait = () => {
    clearTimeout(tooLong);
    arrive();
    intro.isWaiting = true;
    document.body.classList.add('waiting');
    box.classList.add('behind');
    watch = setInterval(() => state.view != 'home' && end(), 100);
  };
  const skip = () => (intro.isOpen ? end() : wait());
  const tooLong = setTimeout(() => !intro.isOpen && wait(), LATEST_END - performance.now()),
    words = titleWords();
  intro = { end, place, words, isOpen: false, isWaiting: false };
  film?.addEventListener('timeupdate', () => {
    if (film.currentTime > SLOWER_FROM && !isSafari) film.playbackRate = SLOWER; // Safari would start again
  });
  for (const type of SKIP) addEventListener(type, skip, { capture: true, passive: true });

  await Promise.race([loadFonts(words), pause(700)]);
  const width = Math.round(place.clientWidth * Math.min(devicePixelRatio || 1, 2)),
    picture = drawTitle(words, width);
  place.prepend(picture);
  place.classList.add('ready');
  await pause(60); // it is on its way before the page gets busy
};

/** The city is about to be drawn: its first picture is the one behind the title */
export const prepareCity = () => {
  const { place, words, isWaiting } = intro,
    picture = place.querySelector('canvas'),
    { left, top, width, height } = place.getBoundingClientRect();
  if (isWaiting) return;
  scene.shiftMiddle(0, 0, true);
  if (picture) scene.title.show(drawTitle(words, picture.width, true), { left, top, width, height });
};
const framesDrawn = async (count) => {
  while (count--) await new Promise(requestAnimationFrame);
};
/** Shows the city. Resolves with the milliseconds that are left for the camera, once it is in sight */
export const openSky = async () => {
  // the first frames take longest: nobody sees that yet
  await Promise.race([framesDrawn(4), pause(1500)]);
  const isFilm = film?.isConnected;
  if (intro && !intro.isWaiting) await pause(isFilm ? (VIEW_FROM - film.currentTime) * 1000 : SOONEST_VIEW - performance.now());
  if (!intro || intro.isWaiting) {
    scene.title.fade();
    endIntro();
    return Infinity;
  }
  const { end } = intro;
  intro.isOpen = true;
  box.classList.add('open');
  setTimeout(() => scene?.title.letGo(), HANDOVER);
  setTimeout(() => intro?.end == end && end(), Math.min(IN_THE_CITY, LATEST_END - performance.now()));
  return ALL_DONE - performance.now();
};

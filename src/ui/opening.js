import { CITY } from '../core/city.js';
import { pause, reducedMotion } from './base.js';

/* The very first thing on the page: a flight through the city, while the rest of the app loads. See ui/intro.js for what follows */

const FIRST_LOOK = 900, // milliseconds until the first second of the film has to be there, and until it has to play
  TOO_SLOW = 1800,
  TITLE_FROM = 2.1, // seconds of the film
  INDIA = 5.5; // hours ahead of universal time
const skyNow = () => {
  const hour = (Date.now() / 36e5 + INDIA) % 24;
  if (hour > 6.7 && hour < 17.6) return 'day';
  return hour > 6 && hour < 18.5 ? 'dusk' : 'night';
};
const isWanted = !reducedMotion && !location.hash,
  { opening: PICTURES, film: FILMS } = CITY;
const isSlowNetwork = () => {
  const { saveData, effectiveType = '4g' } = navigator.connection ?? {};
  return saveData || effectiveType != '4g';
};
// Safari only plays a film that the server sends in parts, and Cloudflare Pages sends it whole: there it is fetched first
export const isSafari = 'GestureEvent' in window,
  download = new AbortController();
let refuse = null; // the browser does not let the film play by itself, as an iPhone that saves power
const isRefused = new Promise((resolve) => (refuse = () => resolve(false)));
const play = (film) => film.play().catch(({ name }) => name == 'NotAllowedError' && refuse());
// a flight through the city, drawn by this app itself. It runs smoothly while the page is busy with the real one
const startFilm = () => {
  const film = document.createElement('video'),
    url = FILMS[skyNow()][innerHeight > innerWidth ? 'tall' : 'wide'];
  Object.assign(film, { muted: true, autoplay: true, playsInline: true, disablePictureInPicture: true, preload: 'auto' });
  if (!isSafari) film.src = url;
  else
    fetch(url, { signal: download.signal })
      .then((answer) => answer.blob())
      .then((file) => {
        film.src = URL.createObjectURL(file);
        play(film);
      })
      .catch(() => {}); // then there is the picture
  return film;
};
export const film = isWanted && FILMS && !isSlowNetwork() ? startFilm() : null;
const isPlaying = new Promise((resolve) => film?.addEventListener('playing', () => resolve(true), { once: true }));
/** Resolves with whether the film plays, as soon as that is sure */
export const isDecided = film ? Promise.race([isPlaying, isRefused]) : Promise.resolve(false);
// gives its memory back, or stops a download that takes too long
export const dropFilm = () => {
  if (!film) return;
  download.abort();
  URL.revokeObjectURL(film.src);
  film.removeAttribute('src');
  film.load();
};
const filmPlays = async () => {
  const answer = await Promise.race([isDecided, pause(FIRST_LOOK)]);
  if (answer !== undefined) return answer;
  const isComing = isSafari || (film.buffered.length && film.buffered.end(0) >= 1);
  return isComing && Promise.race([isDecided, pause(TOO_SLOW - FIRST_LOOK)]);
};
/**
 * What the title is shown over. The film is on the page from the first moment, as the browser plays it even while the scripts keep the page
 * busy. When it does not play, there is a picture of the city: no film, slow network, or the phone saves power
 */
const openView = async (box) => {
  const sky = box.querySelector('.sky');
  if (film) {
    sky.append(film);
    play(film);
    if (await filmPlays()) {
      box.style.setProperty('--title-from', `${Math.max(0, TITLE_FROM - film.currentTime)}s`);
      box.classList.add('film');
      return;
    }
    film.remove();
    dropFilm();
  }
  box.classList.add('still'); // the title does not wait for the picture
  const picture = new Image();
  Object.assign(picture, { alt: '', fetchPriority: 'high', src: PICTURES?.[skyNow()] ?? '' });
  await picture.decode().then(
    () => sky.append(picture),
    () => {}, // without it there is the sky
  );
};
const openBox = () => {
  const box = document.createElement('div');
  box.id = 'intro';
  box.className = skyNow();
  box.innerHTML = '<div class="sky"></div><div class="shade"></div><div class="title"></div>';
  document.body.append(box);
  document.body.classList.add('intro-on');
  openView(box);
  return box;
};
export const box = isWanted ? openBox() : null;

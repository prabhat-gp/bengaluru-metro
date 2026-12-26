import { scene } from '../state.js';
import { t, lang } from '../i18n/index.js';
import { $, esc, morph } from './base.js';
import { icons } from './icons.js';
import { layout } from './sheet.js';

// the ways to see the city besides the map
const WAYS = {
  fly: { icon: icons.fly, name: () => t('Fly'), note: () => t('Anywhere, like a drone') },
  walk: { icon: icons.walk, name: () => t('Walk'), note: () => t('On the street, as you would') },
  drive: { icon: icons.auto, name: () => t('Drive an auto'), note: () => t('Take the wheel') },
  bus: { icon: icons.bus, name: () => t('Follow a bus'), note: () => t('Sit back and watch') },
  rickshaw: { icon: icons.outside, name: () => t('Follow an auto'), note: () => t('Through the small streets') },
};
const KEYS = {
  KeyW: ['ahead', 1],
  ArrowUp: ['ahead', 1],
  KeyS: ['ahead', -1],
  ArrowDown: ['ahead', -1],
  KeyD: ['right', 1],
  ArrowRight: ['right', 1],
  KeyA: ['right', -1],
  ArrowLeft: ['right', -1],
  KeyE: ['up', 1],
  Space: ['up', 1],
  KeyQ: ['up', -1],
};
const REACH = 46, // pixels: how far the thumb moves the stick
  FAST_FROM = 0.92; // of that
const hasTouch = matchMedia('(pointer:coarse)').matches;
const held = new Set();
let way = null, // one of WAYS
  isOnTour = false;

const inLanguage = (texts) => texts[lang] ?? texts.en;
const hintNow = () => {
  if (way == 'bus' || way == 'rickshaw') return t('Drag to look around');
  if (hasTouch) return way == 'drive' ? t('Steer with the stick') : t('Stick to move, drag to look');
  if (way == 'fly') return t('W A S D to fly, drag to look, E and Q for up and down, Shift is faster');
  return way == 'drive' ? t('W A S D or the arrows to drive, Shift is faster') : t('W A S D to walk, drag to look, Shift to run');
};

const popupHtml = () => {
  const ways = Object.entries(WAYS).map(
    ([id, { icon, name, note }]) =>
      `<button class="way" data-camera="${id}" aria-pressed="${id == way}">${icon}<span><b>${name()}</b><small>${note()}</small></span></button>`,
  );
  const places = scene.sights.map(({ name }, i) => `<button class="chip" data-sight="${i}">${esc(inLanguage(name))}</button>`);
  return (
    `<small>${t('See the city')}</small><div class="ways">${ways.join('')}</div>` +
    `<small>${t('Landmarks')}</small>` +
    `<button class="btn" data-sight="0">${icons.play}<span>${t('Take the tour')}</span></button>` +
    `<div class="chips">${places.join('')}</div>` +
    `<button class="switch" role="switch" data-action="metro" aria-checked="${scene.hasMetro}"><span>${t('Show the metro')}</span><i></i></button>`
  );
};
/** The metro can be switched off: then only the city is left */
export const switchMetro = () => {
  scene.hasMetro = !scene.hasMetro;
  showCameraPopup(true);
};
export const showCameraPopup = (visible) => {
  if (visible && !scene) return;
  $('camera-popup').hidden = !visible;
  $('camera-button').setAttribute('aria-expanded', visible);
  if (visible) $('camera-popup').innerHTML = popupHtml();
};

const release = () => {
  held.clear();
  $('stick').firstElementChild.style.translate = '';
};
const drawBar = (html) => {
  const bar = $('camera-bar');
  bar.hidden = !html;
  if (html) morph(bar, html);
};
const showWay = () => {
  document.body.classList.toggle('free', Boolean(way) || isOnTour);
  document.body.dataset.camera = way ?? (isOnTour ? 'tour' : 'map');
  const canSteer = way && way != 'bus' && way != 'rickshaw';
  $('stick').hidden = !(hasTouch && canSteer);
  $('lift').hidden = !(hasTouch && way == 'fly');
  if (way)
    drawBar(
      `${WAYS[way].icon}<p><b>${WAYS[way].name()}</b><small id="camera-hint">${hintNow()}</small></p>` +
        `<button class="chip" data-camera="map">${icons.x}<span>${t('Back to the map')}</span></button>`,
    );
  else if (!isOnTour) drawBar('');
  layout();
};
/** wanted: one of WAYS, or 'map' */
export const setCamera = (wanted) => {
  showCameraPopup(false);
  if (!scene) return;
  release();
  const isOn = scene.goFree(wanted == 'map' ? null : wanted);
  way = isOn && wanted != 'map' ? wanted : null;
  if (!isOn) scene.goFree(null);
  if (wanted != 'map') scene.poke();
  showWay();
  if (way) document.activeElement?.blur?.();
  return isOn;
};
export const startTour = (index) => {
  showCameraPopup(false);
  if (!scene) return;
  if (way) setCamera('map');
  scene.on.tour = (stop) => {
    isOnTour = Boolean(stop);
    showWay();
    if (stop)
      drawBar(
        `<p><b>${esc(inLanguage(stop.name))}</b><small>${esc(inLanguage(stop.note))}</small></p>` +
          `<button class="chip" data-camera="next">${icons.next}<span>${stop.index + 1}/${stop.count}</span></button>` +
          `<button class="chip" data-camera="map" aria-label="${t('Close')}">${icons.x}</button>`,
      );
  };
  scene.startTour(index);
  scene.poke();
};
export const pickCamera = (wanted) => {
  if (wanted == 'next') return scene?.skipTour();
  if (wanted == 'map' && isOnTour) return scene.stopTour();
  setCamera(wanted);
};

const wishNow = () => {
  const wish = scene?.wish;
  if (!wish) return;
  Object.assign(wish, { ahead: 0, right: 0, up: 0 });
  for (const code of held) {
    const [axis, amount] = KEYS[code];
    wish[axis] = Math.max(-1, Math.min(1, wish[axis] + amount));
  }
};
const onKeyDown = (event) => {
  if (event.key == 'Escape' && (way || isOnTour)) return pickCamera('map');
  if (!way || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.key == 'Shift') scene.wish.isFast = true;
  if (!KEYS[event.code]) return;
  event.preventDefault();
  held.add(event.code);
  wishNow();
};
const onKeyUp = (event) => {
  if (event.key == 'Shift' && scene?.wish) scene.wish.isFast = false;
  if (held.delete(event.code)) wishNow();
};
const listenToStick = () => {
  const stick = $('stick'),
    knob = stick.firstElementChild;
  let thumb = null;
  const move = ({ clientX, clientY }) => {
    const { left, top, width, height } = stick.getBoundingClientRect(),
      [x, y] = [clientX - left - width / 2, clientY - top - height / 2],
      far = Math.hypot(x, y) || 1,
      share = Math.min(1, far / REACH);
    knob.style.translate = `${(x / far) * share * REACH}px ${(y / far) * share * REACH}px`;
    if (scene?.wish)
      Object.assign(scene.wish, {
        right: (x / far) * share,
        ahead: (-y / far) * share,
        isFast: share > FAST_FROM && way != 'walk',
      });
  };
  const end = ({ pointerId }) => {
    if (pointerId != thumb) return;
    thumb = null;
    knob.style.translate = '';
    if (scene?.wish) Object.assign(scene.wish, { right: 0, ahead: 0, isFast: false });
  };
  stick.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    thumb = event.pointerId;
    stick.setPointerCapture(thumb);
    move(event);
  });
  stick.addEventListener('pointermove', (event) => event.pointerId == thumb && move(event));
  stick.addEventListener('pointerup', end);
  stick.addEventListener('pointercancel', end);
};
const listenToLift = () => {
  for (const button of $('lift').children) {
    const set = (up) => (event) => {
      event.preventDefault();
      if (scene?.wish) scene.wish.up = up;
    };
    button.addEventListener('pointerdown', set(+button.dataset.lift));
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) button.addEventListener(type, set(0));
  }
};
export const makeCameraControls = () => {
  $('camera-button').insertAdjacentHTML('afterbegin', icons.eye);
  $('lift').children[0].innerHTML = icons.up;
  $('lift').children[1].innerHTML = icons.down;
  $('camera-button').onclick = () => showCameraPopup($('camera-popup').hidden);
  addEventListener('keydown', onKeyDown);
  addEventListener('keyup', onKeyUp);
  addEventListener('blur', () => {
    release();
    wishNow();
  });
  listenToStick();
  listenToLift();
};

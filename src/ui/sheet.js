import { scene, state } from '../state.js';
import { t } from '../i18n/index.js';
import { $, isPhone, isSideways, safeInset } from './base.js';
import { refit } from './look.js';

/**
 * The panel. On a phone it is a sheet at the bottom with three levels: low, mid and full. Its content moves it too, until it is fully
 * open: then it scrolls, and only a pull down at its top moves the panel.
 */
let level = 'low',
  height = 0,
  drag = null,
  coveredAreas = [];

const MID_SHARE = { home: 0.6, stations: 0.42, station: 0.46, future: 0.4, line: 0.42 }, // of the screen, others half of it
  DRAG_START = 6, // pixels
  CORNER_BUTTONS = 56; // the clock and the compass above the panel

const setSheetHeight = (pixels) => document.documentElement.style.setProperty('--sheet', pixels + 'px');
const maxHeight = () => innerHeight - safeInset('top') - (state.activeField ? 8 : CORNER_BUTTONS);

// pages that scroll mark the part that always has to show
const peekHeight = () => {
  const peek = $('page').querySelector('[data-peek]');
  return peek ? peek.getBoundingClientRect().bottom - $('page').getBoundingClientRect().top + 18 : 0;
};
const fixedHeight = () => {
  const parts = [...$('panel').children].filter((part) => part.id != 'scroller' && part.offsetHeight),
    padding = parseFloat(getComputedStyle($('panel')).paddingBottom) || 0;
  return parts.reduce((sum, part) => {
    const { marginTop, marginBottom } = getComputedStyle(part);
    return sum + part.offsetHeight + parseFloat(marginTop) + parseFloat(marginBottom);
  }, padding);
};
const levelHeights = () => {
  const fixed = fixedHeight(),
    peek = peekHeight(),
    summary = $('summary').parentElement == $('scroller') ? $('summary').offsetHeight + 12 : 0,
    all = fixed + summary + $('page').offsetHeight + 22,
    low = fixed + peek,
    leastMid = peek ? low : low + 22,
    most = maxHeight();
  return {
    low: Math.min(most, low),
    mid: Math.min(most, Math.max(leastMid, Math.min(all, innerHeight * (MID_SHARE[state.view] ?? 0.5)))),
    full: Math.min(most, Math.max(low, all)),
  };
};

export const panelBox = () => {
  const panel = $('panel');
  if (panel.hidden) return { left: 0, right: 0, top: innerHeight, height: 0, width: 0 };
  const box = panel.getBoundingClientRect();
  if (!isPhone()) return box;
  // while it slides, count with the height it will have
  const shown = height || box.height;
  return { left: 0, right: innerWidth, width: innerWidth, height: shown, top: innerHeight - shown };
};
export const rideBarTop = () => ($('ride').hidden ? null : $('ride').getBoundingClientRect().top);

export const getLevel = () => level;
export const setLevel = (next) => {
  level = next;
  layout();
};

// the summary of a trip stands still above the page, or scrolls with it where there is little room
const arrangeParts = () => {
  const summary = $('summary'),
    body = $('scroller'),
    isLow = isPhone() && level == 'low' && !state.activeField,
    scrolls = ((isPhone() && !isLow) || isSideways()) && !summary.hidden;
  $('trip-buttons').hidden = summary.hidden || !(isLow || isSideways());
  if (scrolls && summary.parentElement != body) body.prepend(summary);
  if (!scrolls && summary.parentElement == body) $('trip-buttons').before(summary);
  $('panel').classList.toggle('bare', isLow && !$('page').querySelector('[data-peek]'));
};
const layoutSheet = () => {
  const panel = $('panel');
  panel.dataset.level = state.activeField ? 'full' : level;
  const levels = levelHeights();
  if (!drag) {
    height = Math.round(state.activeField ? maxHeight() : levels[level]);
    panel.style.height = height + 'px';
  }
  setSheetHeight(height);
  panel.classList.toggle('tall', innerHeight - height < 210);
  $('grip').setAttribute('aria-expanded', level != 'low');
  $('grip').setAttribute('aria-label', level == 'full' ? t('Make the panel smaller') : t('Show more'));
};
// moves the middle of the picture into the part of the screen that is free
const shiftScene = () => {
  if (document.body.classList.contains('free')) return scene.shiftMiddle(0, 0); // the panel is away, see camera.js
  const { width, right, height: panelHeight } = panelBox(),
    top = rideBarTop(),
    rideBar = top ? innerHeight - top : 0;
  if (isPhone()) scene.shiftMiddle(0, Math.min(0.3, (rideBar || panelHeight) / innerHeight / 2));
  else scene.shiftMiddle(width ? Math.min(0.2, (right + 6) / 2 / innerWidth) : 0, Math.min(0.12, rideBar / innerHeight / 2));
};
export function layout() {
  const panel = $('panel');
  arrangeParts();
  if (isPhone() && !panel.hidden) layoutSheet();
  else {
    panel.style.height = '';
    height = 0;
    setSheetHeight(panel.hidden && rideBarTop() ? innerHeight - rideBarTop() : 0);
  }
  coveredAreas = ['panel', 'top-bar', 'zoom-buttons', 'compass', 'credits', 'ride', 'locate', 'trip-buttons']
    .map($)
    .filter((part) => !part.hidden)
    .map((part) => (part == panel ? panelBox() : part.getBoundingClientRect()));
  if (scene) shiftScene();
}
export const isCovered = ([left, top, right, bottom]) =>
  coveredAreas.some((area) => left < area.right && right > area.left && top < (area.bottom ?? innerHeight) && bottom > area.top);

const settle = () => {
  const before = height;
  layout();
  if (level == 'low') $('scroller').scrollTop = 0;
  // show the same in the new space, unless somebody has moved the map by hand
  if (scene && level != 'full' && Math.abs(before - height) > 8 && performance.now() - scene.touched > 4000) refit(700);
};
export const raise = (next = 'mid') => {
  level = next;
  settle();
};

const startDrag = (event) => {
  if (!isPhone() || state.activeField || event.button || event.target.closest('input,select,#tabs')) return;
  const isInPage = level == 'full' && $('scroller').contains(event.target);
  if (isInPage && $('scroller').scrollTop > 0) return;
  drag = {
    id: event.pointerId,
    startY: event.clientY,
    startHeight: $('panel').offsetHeight,
    y: event.clientY,
    time: performance.now(),
    speed: 0, // pixels a millisecond, upwards
    moved: 0,
    isMoving: false,
    isInPage,
  };
};
const moveDrag = (event) => {
  if (!drag || event.pointerId != drag.id) return;
  if (!event.buttons) return endDrag(event); // released outside the window
  const panel = $('panel'),
    up = drag.startY - event.clientY,
    now = performance.now();
  drag.moved = Math.max(drag.moved, Math.abs(up));
  if (drag.moved < DRAG_START) return;
  if (!drag.isMoving) {
    if (drag.isInPage && (up > 0 || event.pointerType == 'mouse')) {
      drag = null;
      return;
    }
    drag.isMoving = true;
    panel.classList.add('dragging');
    try {
      panel.setPointerCapture(drag.id);
    } catch {}
  }
  drag.speed = drag.speed * 0.6 + ((drag.y - event.clientY) / Math.max(1, now - drag.time)) * 0.4;
  drag.y = event.clientY;
  drag.time = now;
  height = Math.max(fixedHeight() + peekHeight() - 30, Math.min(maxHeight(), drag.startHeight + up));
  panel.style.height = height + 'px';
  setSheetHeight(height);
};
const endDrag = (event) => {
  if (!drag || event.pointerId != drag.id) return;
  const { isMoving, speed } = drag;
  drag = null;
  $('panel').classList.remove('dragging');
  if (!isMoving) return;
  $('panel').dataset.moved = performance.now();
  const levels = levelHeights(),
    target = height + speed * 180,
    distance = (name) => Math.abs(levels[name] - target);
  level = Object.keys(levels).reduce((best, name) => (distance(name) < distance(best) ? name : best));
  settle();
};
// the tap that ends a drag is not a click
const ignoreClickAfterDrag = (event) => {
  if (performance.now() - (+$('panel').dataset.moved || -Infinity) > 60) return;
  event.stopPropagation();
  event.preventDefault();
};

export function makeSheet() {
  const panel = $('panel');
  panel.addEventListener('pointerdown', startDrag);
  panel.addEventListener('pointermove', moveDrag);
  document.addEventListener('pointerup', endDrag, true);
  document.addEventListener('pointercancel', endDrag, true);
  panel.addEventListener('click', ignoreClickAfterDrag, true);
  // keeps the browser from scrolling while a finger pulls the panel down
  const holdPage = (event) => {
    if (drag?.isInPage && event.cancelable && (drag.isMoving || event.touches[0].clientY > drag.startY)) event.preventDefault();
  };
  $('scroller').addEventListener('touchmove', holdPage, { passive: false });
  $('grip').onclick = () => {
    const levels = levelHeights();
    raise(['mid', 'full'].find((name) => levels[name] > height + 8) || 'low');
  };
  // the keyboard of a phone lies over the page: the lists get as much room at their end
  window.visualViewport?.addEventListener('resize', () => {
    const isZoomed = visualViewport.scale > 1.05,
      keyboard = isZoomed ? 0 : Math.max(0, Math.round(innerHeight - visualViewport.height));
    document.documentElement.style.setProperty('--keyboard', keyboard + 'px');
  });
}

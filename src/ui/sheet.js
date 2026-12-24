/* The panel. On a laptop it stands at the left; on a phone it is a sheet with three heights that slides up and down. */
import { M, st } from '../state.js';
import { t } from '../i18n/index.js';
import { $, phone, sideways, inset } from './base.js';
import { refit } from './look.js';

let level = 'low', // low: only what is needed, the map has the rest. mid: about half of the screen. full
  h = 0,
  drag = null,
  rects = [];

// how much of the screen a page takes at its middle height
const SHARE = { home: 0.6, future: 0.4, line: 0.42, list: 0.42, stn: 0.46, trip: 0.5 };

const LOW = () => {
  let s = parseFloat(getComputedStyle($('panel')).paddingBottom) || 0;
  for (const e of $('panel').children)
    if (e.id != 'body' && e.offsetHeight) {
      const c = getComputedStyle(e);
      s += e.offsetHeight + parseFloat(c.marginTop) + parseFloat(c.marginBottom);
    }
  // pages that scroll: down to what has to stay in sight
  const k = $('out').querySelector('[data-peek]');
  return k ? s + k.getBoundingClientRect().bottom - $('out').getBoundingClientRect().top + 18 : s;
};
const MAX = () => innerHeight - inset('t') - (st.act ? 8 : 56); // below the clock and the compass, which are away while someone types
const heights = () => {
  const low = LOW(),
    peek = $('out').querySelector('[data-peek]'),
    sum = $('sum').parentElement == $('body') ? $('sum').offsetHeight + 12 : 0,
    fixed = peek ? low - 18 - (peek.getBoundingClientRect().bottom - $('out').getBoundingClientRect().top) : low,
    all = fixed + sum + $('out').offsetHeight + 22;
  return {
    low: Math.min(MAX(), low),
    mid: Math.min(MAX(), Math.max(peek ? low : low + 22, Math.min(all, innerHeight * (SHARE[st.v] || 0.5)))),
    full: Math.min(MAX(), Math.max(low, all)),
  };
};
export const panelBox = () => {
  const p = $('panel');
  if (p.hidden) return { left: 0, right: 0, top: innerHeight, height: 0, width: 0 };
  const b = p.getBoundingClientRect();
  // while it slides, count with the height it will have
  return phone()
    ? { left: 0, right: innerWidth, width: innerWidth, height: h || b.height, top: innerHeight - (h || b.height) }
    : b;
};
// top edge of the bar shown during a ride
export const barTop = () => ($('ride').hidden ? null : $('ride').getBoundingClientRect().top);

export const setLevel = (l) => {
  level = l;
  layout();
};
export const getLevel = () => level;

/* what a phone shows depends on the height: below a trip the two things people want next, and higher up (or held sideways) the summary scrolls away with the steps */
const parts = () => {
  const low = phone() && level == 'low' && !st.act,
    sum = $('sum'),
    inside = ((phone() && !low) || sideways()) && !sum.hidden;
  $('go').hidden = !(low || sideways()) || sum.hidden; // sideways it lies on the map
  if ((sum.parentElement == $('body')) != inside) inside ? $('body').prepend(sum) : $('go').before(sum);
  $('panel').classList.toggle('bare', low && !$('out').querySelector('[data-peek]')); // nothing of the scrolling part is in sight
};

/* puts the sheet at its height and tells the scene which part of the screen is free */
export function layout() {
  const p = $('panel');
  parts();
  if (phone() && !p.hidden) {
    p.dataset.level = st.act ? 'full' : level;
    const q = heights();
    if (!drag) {
      h = Math.round(st.act ? MAX() : q[level]);
      p.style.height = h + 'px';
    }
    const top = innerHeight - h;
    $('src').style.bottom = $('loc').style.bottom = '';
    document.documentElement.style.setProperty('--sheet', innerHeight - top + 'px');
    p.classList.toggle('tall', top < 210); // no room for the button and the sources above it
    $('grip').setAttribute('aria-expanded', level != 'low');
    $('grip').setAttribute('aria-label', level == 'full' ? t('Make the panel smaller') : t('Show more'));
  } else {
    p.style.height = '';
    h = 0;
    document.documentElement.style.setProperty('--sheet', p.hidden && barTop() ? innerHeight - barTop() + 'px' : '0px');
  }
  rects = ['panel', 'top', 'ctl', 'cmp', 'src', 'ride', 'loc', 'go']
    .map((i) => $(i))
    .filter((e) => !e.hidden)
    .map((e) => (e.id == 'panel' ? panelBox() : e.getBoundingClientRect()));
  if (!M) return;
  const b = panelBox(),
    bar = barTop();
  if (phone()) M.aside(0, Math.min(0.3, (bar ? innerHeight - bar : b.height) / innerHeight / 2));
  else
    M.aside(
      b.width ? Math.min(0.2, (b.right + 6) / 2 / innerWidth) : 0,
      bar ? Math.min(0.12, (innerHeight - bar) / innerHeight / 2) : 0,
    );
}
// labels on the map keep clear of what lies over it
export const covered = (b) =>
  rects.some((r) => r && b[0] < r.right && b[2] > r.left && b[1] < (r.bottom ?? innerHeight) && b[3] > r.top);

/* Dragging. The content moves the panel too, until the panel is fully open: then it scrolls, and only a pull down at its top moves the panel */
export function makeSheet() {
  const p = $('panel'),
    body = $('body');
  p.addEventListener('pointerdown', (e) => {
    if (!phone() || st.act || e.button || e.target.closest('input,select,#tabs')) return;
    const pull = level == 'full' && body.contains(e.target);
    if (pull && body.scrollTop > 0) return;
    drag = { y: e.clientY, h: p.offsetHeight, t: performance.now(), last: e.clientY, v: 0, moved: 0, id: e.pointerId, pull };
  });
  p.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId != drag.id) return;
    if (!e.buttons) return end(e); // lifted somewhere nobody told us
    const dy = drag.y - e.clientY,
      now = performance.now();
    drag.moved = Math.max(drag.moved, Math.abs(dy));
    if (drag.moved < 6) return;
    if (!drag.on) {
      if (drag.pull && (dy > 0 || e.pointerType == 'mouse')) return void (drag = null); // it scrolls
      drag.on = 1;
      p.classList.add('drag');
      try {
        p.setPointerCapture(drag.id);
      } catch {}
    }
    drag.v = drag.v * 0.6 + ((drag.last - e.clientY) / Math.max(1, now - drag.t)) * 0.4;
    drag.last = e.clientY;
    drag.t = now;
    h = Math.max(LOW() - 30, Math.min(MAX(), drag.h + dy));
    p.style.height = h + 'px';
    document.documentElement.style.setProperty('--sheet', h + 'px');
  });
  // keeps the browser from scrolling while a finger pulls the panel down
  body.addEventListener(
    'touchmove',
    (e) => {
      if (drag?.pull && e.cancelable && (drag.on || e.touches[0].clientY > drag.y)) e.preventDefault();
    },
    { passive: false },
  );
  const end = (e) => {
    if (!drag || e.pointerId != drag.id) return;
    const d = drag;
    drag = null;
    p.classList.remove('drag');
    if (!d.on) return;
    p.dataset.moved = performance.now(); // the tap that ends a drag is not a click
    const q = heights(),
      want = h + d.v * 180; // where it would slide to
    level = Object.keys(q).reduce((a, k) => (Math.abs(q[k] - want) < Math.abs(q[a] - want) ? k : a), 'low');
    settle();
  };
  document.addEventListener('pointerup', end, true);
  document.addEventListener('pointercancel', end, true);
  p.addEventListener(
    'click',
    (e) => {
      if (performance.now() - (+p.dataset.moved || -1e9) < 60) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true,
  );
  // the grip: one step up, and from the top down again
  $('grip').onclick = () => {
    const q = heights();
    level = ['mid', 'full'].find((k) => q[k] > h + 8) || 'low';
    settle();
  };
  // the keyboard of a phone lies over the page: the lists get as much room at their end
  window.visualViewport?.addEventListener('resize', () =>
    document.documentElement.style.setProperty(
      '--kb',
      (visualViewport.scale > 1.05 ? 0 : Math.max(0, Math.round(innerHeight - visualViewport.height))) + 'px',
    ),
  );
}
// opens the panel, half way or fully
export const raise = (l = 'mid') => {
  level = l;
  settle();
};
const settle = () => {
  const was = h;
  layout();
  if (level == 'low') $('body').scrollTop = 0;
  // more or less room for the map: show the same in it again, unless somebody has moved the map by hand
  if (M && level != 'full' && Math.abs(was - h) > 8 && performance.now() - M.touched > 4000) refit(700);
};

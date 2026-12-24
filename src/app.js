/* The app: which screen is on, where Back leads, and what a tap does. The screens themselves are in ui/. */
import { N, P, S, M, st } from './state.js';
import { t, stn, futStn, place, setLang, LANGS, lang } from './i18n/index.js';
import { $, esc, morph, phone, small, still, keep } from './ui/base.js';
import { IC } from './ui/icons.js';
import { clk, dayName } from './ui/format.js';
import { suggest, set, choose, makeSearch } from './ui/search.js';
import { ofStation, ofPlace, nameOf, trip, ends, find, pickWay, legsOf, steps, tripHtml, sumHtml, goHtml } from './ui/trip.js';
import { whenHtml, whenText, pickMode, readWhen, setWhen, cityTime, syncClock, pop, setLight, lightTick } from './ui/when.js';
import { listHtml, rowsOf, boardHtml, trainHtml } from './ui/stations.js';
import { futureHtml, lineHtml } from './ui/future.js';
import { ride, getIn, drawRide, rideTick, rideView, rideGo, skip, pause, speed, setCab, endRide } from './ui/ride.js';
import {
  lookTrip,
  lookWalk,
  lookExit,
  lookStep,
  lineView,
  futureView,
  stationView,
  whole,
  refit,
  exTags,
  markMine,
} from './ui/look.js';
import { layout, makeSheet, setLevel, getLevel, raise } from './ui/sheet.js';
import { whereAmI } from './ui/locate.js';
import { aboutHtml } from './ui/about.js';
import { flat, drawFlat, flatRoute, flatTrains } from './flat/map.js';

/* ---------- the first screen ---------- */
const quiet = () => {
  const n = cityTime();
  return !P.running(n.day, n.t).length;
};
const links = () => `<div class="lk"><button data-a="about">${t('About this app')}</button></div>`;
// a message, or that no train runs now
const noteHtml = () => {
  const n = cityTime();
  return `${st.said ? `<p class="note" role="status">${esc(st.said)}</p>` : ''}${
    quiet()
      ? `<p class="note">${t('No trains at this hour. The first ones start around {time}.', { time: clk(P.tripsOf(P.service(n.t > 72000 ? n.day + 1 : n.day))[0].t0) })} <button data-a="rush" class="lt">${t('Show 5:30 pm')}</button></p>`
      : ''
  }`;
};
const quick = () =>
  ['KGWA', 'WHTM', 'ETCT'].map((k) => `<button class="chip" data-to="${k}">${esc(stn(P.byId[k]))}</button>`).join('');
// a phone starts with one field and a row of quick choices. The map has the rest of the screen
const asking = () => st.v == 'home' && small() && !st.act && !st.wait && !st.from && !st.to && !st.whenOpen;
const askHtml = () =>
  `<div class="aq"><button data-a="ask">${IC.find}<span>${t('Where to?')}</span></button><button data-a="askwhen" aria-label="${whenText()}">${IC.time}<span>${whenText(1)}</span></button></div>${noteHtml()}<div class="qk"><button class="chip" data-a="sample">${IC.play}${t('See a sample trip')}</button>${quiet() ? '' : quick()}</div>`;
const homeHtml = () => {
  if (asking()) return links();
  return `${noteHtml()}${quiet() ? '' : `<div class="chips">${quick()}</div>`}<button class="ex" data-a="sample"><span class="eb">${IC.play}</span><span><b>${t('See a sample trip')}</b><small>${t('ISKCON Temple to Church Street, door to door')}</small></span>${IC.chev}</button>${links()}`;
};
/* a short message. On the first screen it stands above the choices. Anywhere else it comes up over the map for a moment, and what is on the screen stays */
export const say = (text) => {
  const open = st.act;
  st.act = null;
  document.activeElement?.blur?.();
  if (st.v == 'home') {
    st.said = text;
    return show('home', true);
  }
  if (open) show(st.v);
  toast(text);
};
let toastT = 0;
export const toast = (text) => {
  const e = $('say');
  e.textContent = text;
  e.classList.add('on');
  clearTimeout(toastT);
  toastT = setTimeout(() => e.classList.remove('on'), 6500);
};

/* ---------- screens ---------- */
const TAB = { home: 'trip', trip: 'trip', ride: 'trip', list: 'stations', stn: 'stations', future: 'future', line: 'future' };
const HTML = {
  home: homeHtml,
  trip: tripHtml,
  stn: boardHtml,
  train: trainHtml,
  list: listHtml,
  future: futureHtml,
  line: lineHtml,
  ride: () => '',
};
// how high the sheet stands when a screen opens, on a phone: as low as it can, so the map has the room
const LEVEL = { stn: 'mid', list: 'mid', future: 'mid', line: 'mid' };
const levelOf = (v) =>
  (v == 'home' && !asking()) || (v == 'trip' && (!st.res || st.res.closed || st.res.late)) ? 'mid' : LEVEL[v] || 'low';

const planHtml = () =>
  `<button data-a="back" class="bk" aria-label="${t('Back')}">${IC.back}</button><button class="od2" data-a="edit" title="${t('Change start or destination')}"><span>${esc(st.from ? nameOf(st.from) : '')}</span>${IC.chev}<span>${esc(st.to ? nameOf(st.to) : '')}</span></button><button class="chip" data-a="editwhen">${IC.time}<span>${whenText(1)}</span></button>`;

/* fresh: true when the screen starts over; "same" when only the time of the trip was changed */
export function show(v, fresh) {
  const was = st.v;
  st.v = v;
  st.tab = TAB[v] || st.tab;
  if (v != 'home') st.said = null;
  if (was != v) st.edit = false;
  for (const b of $('tabs').children)
    b.dataset.tab == st.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  const plan = v == 'home' || v == 'trip',
    typing = !!st.act && plan;
  $('panel').hidden = v == 'ride';
  $('panel').dataset.v = v;
  $('panel').classList.toggle('typing', typing);
  // on a phone a finished trip shows its two ends in one line
  const brief = v == 'trip' && !typing && !st.edit && small();
  const ask = asking();
  $('ask').hidden = !ask;
  morph($('ask'), ask ? askHtml() : '');
  $('plan').hidden = !plan || brief || ask;
  $('brief').hidden = !brief;
  if (brief) morph($('brief'), planHtml());
  $('title').hidden = v == 'trip' || typing;
  if (plan) {
    morph($('when'), typing ? '' : whenHtml());
    if (!st.act)
      for (const k of ['from', 'to']) {
        $(k).setAttribute('aria-expanded', false);
        $(k).value = st.wait == k ? t('Finding you…') : st[k] ? nameOf(st[k]) : '';
      }
  }
  for (const k of ['from', 'to']) $('x' + k).hidden = !st[k];
  const sum = v == 'trip' && !typing ? sumHtml() : '';
  $('sum').hidden = !sum;
  morph($('sum'), sum);
  morph($('go'), sum && goHtml());
  if (typing) suggest();
  else {
    const h = HTML[v]();
    if (was != v || fresh === true || $('sug')) $('out').innerHTML = h;
    else morph($('out'), h);
    if (v == 'list' && $('q').value != st.q) $('q').value = st.q;
  }
  if (was != v || fresh === true) {
    $('body').scrollTop = 0;
    if (phone()) setLevel(levelOf(v));
  }
  const row = $('out').querySelector('.times');
  if (row && (was != v || fresh)) row.scrollLeft = st.res?.by ? 9999 : 0;
  layout();
  if (window.ready == -1 && !flat.wide != (v != 'future' && v != 'line')) drawFlat(v != 'future' && v != 'line');
  flatRoute();
  if (M && (was != v || fresh)) scene(v, fresh);
}
// what the city shows with it
function scene(v, fresh) {
  M.future = v == 'future' ? st.year : v == 'line' ? N.fut[st.fut].year : 0;
  M.on.loose = v == 'home';
  M.on.drift = v == 'home' && !still;
  if (v == 'ride') return;
  M.cut = v == 'stn' && st.ex === null && M.spot[st.stn][0][1] < 0;
  if (v != 'trip') {
    M.setRoute(null);
    M.setOnly(null);
    M.setWalks(null);
    M.exit(null);
    M.open(null);
    M.mine(null);
    M.setTags(v == 'stn' ? exTags(st.stn) : null);
    M.mark(v == 'stn' ? [st.stn] : []);
  }
  if (v == 'trip') {
    if (fresh == 'same') {
      M.setRoute(legsOf(trip()));
      markMine();
    }
    lookTrip(fresh == 'same' ? 900 : undefined);
  }
  if (v == 'list') lineView();
}

/* ---------- going from one to the other ---------- */
const goHome = () => {
  st.from = st.to = st.res = st.foot = st.stn = st.train = st.act = st.wait = null;
  try {
    history.replaceState(null, '', location.pathname + location.search);
  } catch {}
  syncClock();
  show('home', true);
  if (M && !M.following) whole();
};
export const openTab = (tab) => {
  st.act = null;
  if (st.ride) endRide(1);
  M?.unfollow();
  st.stn = st.train = null;
  if (tab == 'trip') {
    show(st.res ? 'trip' : 'home', true);
    if (!st.res) whole();
  } else if (tab == 'stations') {
    st.q = '';
    show('list', true);
  } else openFuture(st.year);
};
export const back = () => {
  if (st.v == 'ride') return endRide();
  M?.unfollow();
  if (st.v == 'trip') return goHome();
  if (st.v == 'line') return openFuture(st.year);
  const to = st.v == 'stn' || st.v == 'train' ? st.prev : 'home';
  st.stn = st.train = null;
  st.ex = null;
  if (to == 'list') show('list', true);
  else if (to == 'future') openFuture(st.year);
  else if (to == 'line') openFut(st.fut);
  else if (st.res) show('trip', true);
  else if (st.v == 'home') goHome();
  else {
    show('home', true);
    whole();
  }
};
const from = () => {
  if (st.v != 'stn' && st.v != 'train') st.prev = st.v;
}; // where Back leads from a station or a train
export const openStation = (i) => {
  from();
  st.stn = i;
  st.train = null;
  st.ex = null;
  st.act = null;
  show('stn', true);
  if (M) stationView(i);
};
export const openTrain = (a) => {
  if (!M) return;
  from();
  st.train = a;
  st.stn = null;
  show('train', true);
  M.follow(a);
  M.goTo({ d: 95, p: 0.24, a: 0.55 }, still ? 1 : undefined);
};
export const openFuture = (y) => {
  st.year = y;
  st.fut = null;
  M?.unfollow();
  show('future', true);
  whole();
};
export const openFut = (i) => {
  st.fut = i;
  show('line', true);
  futureView(i);
};
const openLine = (id) => {
  st.line = st.line == id ? null : id;
  lineView();
  show('list');
  if (st.line)
    requestAnimationFrame(() =>
      document.querySelector(`[data-ln="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }),
    );
};
// an exit was tapped, in a list or on the map
const pickExit = (k) => {
  const e = P.exit(k);
  if (!e || (st.v == 'ride' && st.ride.at == 'go')) return;
  if (st.v == 'stn') {
    st.ex = k;
    if (M) {
      M.cut = 0;
      M.exit(e);
      M.setTags(exTags(e.s, k));
      lookExit(e, S[e.s]);
    }
    return show('stn');
  }
  if (!st.res) return;
  const end = ends()[1].s.i == e.s ? 1 : 0;
  if (end && !st.to.place) st.ex = k;
  if (st.v == 'trip') {
    // its step in the list opens too
    const i = steps().findIndex((s) => s.look == (end ? 'b' : 'a'));
    if (i >= 0) st.open = i;
  }
  if (st.v == 'trip' && phone() && getLevel() == 'full') setLevel('mid'); // room for the map: the exit is to be seen on it
  lookWalk(end);
  if (st.v == 'ride') return drawRide();
  show(st.v);
  if (!phone() || getLevel() != 'low') toStep();
};
// brings the open step into sight. On a phone to the top of the list, also once the panel has come down
const toStep = () => {
  const go = () => {
    const e = $('out').querySelector('[data-step][aria-expanded=true]')?.parentElement,
      b = $('body');
    if (!e) return;
    if (!small()) return e.scrollIntoView({ block: 'nearest' });
    b.scrollTop += e.getBoundingClientRect().top - b.getBoundingClientRect().top - 4;
  };
  go();
  if (phone()) setTimeout(go, 330);
};
export const sample = () => {
  const g = (n) => ofPlace(P.search(n, 5).find((e) => e.kind == 'place'));
  if (quiet()) setWhen('at', P.now().day, 17.5 * 3600);
  st.from = g('ISKCON Temple');
  st.to = g('Church Street');
  st.wait = null;
  find();
};

/* ---------- once a second ---------- */
let beat = 0;
let dark0 = false; // whether the page is dark
export const tick = () => {
  beat++;
  const n = st.ride && M ? { day: M.clock.day, t: M.clock.t } : cityTime(),
    run = P.running(n.day, n.t).length,
    other = st.when || st.ride,
    far = n.day != P.now().day;
  morph(
    $('clock'),
    `<b class="n">${clk(n.t)}</b><span class="m n">${other && far ? dayName(n.day) + ', ' : ''}${run ? t(run == 1 ? '1 train' : '{n} trains', { n: run }) : t('no trains')}</span>`,
  );
  $('now').hidden = !(st.when && !st.ride);
  if (M) {
    lightTick();
    if (st.when && !st.ride && (M.clock.day != n.day || Math.abs(M.clock.t - n.t) > 4)) syncClock(); // the city stands still while the page is in the background: catch up
    const dark = M.U.uNight.value > 0.5;
    if (document.body.classList.toggle('dark', dark) != dark0) {
      dark0 = dark;
      document.querySelector('meta[name=theme-color]').content = dark ? '#12161d' : '#dfe6e4'; // the bars of a phone's browser
    }
    if (st.v == 'train') {
      const on = M.following?.tr == st.train.tr;
      if (on) st.train.off = M.following.off; // it goes on after midnight
      const i = M.trainInfo(st.train);
      if (i.ended && i.then) {
        st.train = i.then; // it turns around and comes back
        if (on) M.follow(i.then, 2);
      }
      if (i.ended && !i.then) back();
      else show('train');
    }
    if (st.v == 'home' && M.following && !st.act) {
      const i = M.trainInfo(M.following);
      if (i.under || i.ended) arrive(1);
    }
  } else flatTrains(n);
  if (st.v == 'stn' && beat % 10 == 0) show('stn');
  if (st.v == 'trip' && !st.act && st.res && beat % 5 == 0) refresh();
};
// the countdown in the summary. Once the chosen train has left, look again for the next ones
const refresh = () => {
  const j = trip(),
    n = cityTime();
  if (!st.when && j && !st.edit && st.open === null && st.pick == 0) {
    const [a] = ends(),
      wait = j.dep - P.lead(a) + (j.day - n.day) * 86400 - n.t;
    if (wait < -75) return find('same');
  }
  morph($('sum'), sumHtml());
};

/* ---------- the opening shot: down to a real train that is running right now, from a side where nothing hides it and the sun is behind you ---------- */
let arriving = 0;
export const arrive = (again) => {
  const n = cityTime(),
    a = P.running(n.day, n.t)
      .map((a) => ({ a, p: M.posOf(a), i: M.trainInfo(a) }))
      .filter((o) => o.p.y > 7 && !o.i.at && o.i.eta > 28 && !(again && M.following && o.a.tr == M.following.tr))
      .map((o) => ({ ...o, m: Math.hypot(o.p.x - 3200, o.p.z - 100) }))
      .sort((p, q) => p.m - q.m)[0];
  if (!a) {
    M.unfollow();
    M.goTo({ x: 1476, z: 22, d: 700, p: 0.3, a: 1.1 }, still ? 1 : undefined);
    return;
  }
  const id = ++arriving,
    t0 = Date.now(),
    seen = M.touched,
    go = () => {
      if (id != arriving || st.v != 'home' || (st.act && M.following) || M.touched != seen) return;
      if (M.city.want(a.p.x, a.p.z, 700) && Date.now() - t0 < 2600) return setTimeout(go, 120);
      const v = M.bestView(a.a, { ds: phone() ? [200, 250] : [125, 165], ahead: still ? [0.1, 4] : [4.5, 9] });
      M.unfollow();
      M.follow(a.a);
      M.goTo({ d: v.d, p: v.p, a: v.a }, still ? 1 : undefined);
    };
  go();
};

/* ---------- links: #from=ETCT&to=p:Church Street, #stations, #future ---------- */
const ofLink = (v) => {
  if (!v) return null;
  if (Object.hasOwn(P.byId, v)) return ofStation(P.byId[v]);
  const n = v.slice(2),
    l = v.startsWith('p:') ? P.search(n, 12) : [],
    r = l.find((e) => e.kind == 'place' && e.name == n) || l[0];
  return r ? (r.kind == 'station' ? ofStation(r.s) : ofPlace(r)) : null;
};
const openLink = () => {
  const q = new URLSearchParams(location.hash.slice(1)),
    a = ofLink(q.get('from')),
    b = ofLink(q.get('to'));
  if (a || b) {
    Object.assign(st, { from: a, to: b, res: null, wait: null });
    if (a && b) find();
    else show('home', true);
  } else if (location.hash == '#stations') show('list', true);
  else if (location.hash == '#future') openFuture(st.year);
  else return false;
  return true;
};

/* ---------- language ---------- */
const langHtml = () =>
  `<div class="sg col" role="group" aria-label="${t('Language')}">${LANGS.map(([k, n]) => `<button data-lang="${k}" lang="${k}" aria-pressed="${k == lang}">${n}</button>`).join('')}</div>`;
export const words = () => {
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
  for (const e of document.querySelectorAll('[data-l]')) e.setAttribute('aria-label', t(e.dataset.l));
  for (const e of document.querySelectorAll('[data-h]')) e.title = t(e.dataset.h);
  for (const e of document.querySelectorAll('[data-p]')) e.placeholder = t(e.dataset.p);
  $('lang').querySelector('b').textContent = LANGS.find((l) => l[0] == lang)[2];
  $('about').querySelector('.in').innerHTML = aboutHtml();
  document.title = t('Bengaluru metro in 3D');
  P.setWords(lang == 'en' ? null : { station: stn, place });
};
const langs = (on) => {
  $('langs').hidden = !on;
  $('lang').setAttribute('aria-expanded', on);
  if (on) $('langs').innerHTML = langHtml();
};
export const speak = async (l) => {
  try {
    if (!(await setLang(l))) return; // another one was chosen meanwhile
  } catch {
    return say(t('This language didn’t load. Check your connection.'));
  }
  keep('lang', lang);
  const u = new URL(location);
  if (u.searchParams.has('lang')) {
    u.searchParams.delete('lang'); // from now on the choice counts, not the link
    history.replaceState(null, '', u);
  }
  words();
  nameMap();
  if (!M) {
    drawFlat(!flat.wide);
    flatRoute();
  }
  if (st.ride) drawRide();
  else show(st.v, st.v == 'trip' ? undefined : true);
  tick();
};
// station and area names on the map, in the language of the app
export const nameMap = async () => {
  if (!M) return;
  if (document.fonts && lang != 'en') {
    const font = document.fonts
      .load(`600 13px "Anek ${lang == 'kn' ? 'Kannada' : 'Devanagari'} Variable"`, lang == 'kn' ? 'ಕ' : 'अ')
      .catch(() => {});
    await Promise.race([font, new Promise((ok) => setTimeout(ok, 1500))]);
    font.then(() => M?.reword()); // when it came late: the names have another width with it
  }
  M?.reword({
    station: stn,
    place: (n) => (n.length > 3 ? place(n[0]) : futStn(n[0])),
    side: (n) => t(n),
    your: () => t('Your train'),
  });
};

/* ---------- taps and keys ---------- */
const ACT = {
  back,
  sample,
  ride,
  skip,
  pause,
  speed,
  endride: () => endRide(),
  getin: getIn,
  ask: () => {
    st.act = 'to';
    show('home');
    $('to').focus();
  },
  askwhen: () => {
    st.whenOpen = true;
    show('home', true);
  },
  cancel: () => {
    st.act = st.wait = null;
    st.whenOpen = st.edit = false;
    document.activeElement?.blur?.();
    if (st.res) show('trip', true);
    else goHome();
  },
  about: () => {
    $('about').showModal();
    $('about').scrollTop = 0;
  },
  sources: () => {
    $('about').showModal();
    $('about').querySelector('.in').lastElementChild.scrollIntoView();
  },
  closeabout: () => $('about').close(),
  live: () => {
    setWhen('now');
    pop(0);
    tick();
  },
  rush: () => setWhen('at', P.now().day, 17.5 * 3600),
  others: () => $('others')?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }),
  when: () => {
    st.whenOpen = !st.whenOpen;
    show(st.v);
  },
  edit: () => {
    st.edit = true;
    show('trip');
    setLevel('mid');
  },
  editwhen: () => {
    st.edit = st.whenOpen = true;
    show('trip');
    setLevel('mid');
  },
  steps: () => raise('full'),
  exits: () => {
    // the last step holds the list of exits
    st.open = $('out').querySelectorAll('.sp').length - 1;
    if (phone()) setLevel('mid');
    show('trip');
    lookStep('b');
    toStep();
  },
  fromhere: () => {
    const s = S[st.stn];
    st.stn = st.res = null;
    set('from', ofStation(s));
  },
  tohere: () => {
    const s = S[st.stn];
    st.stn = st.res = null;
    set('to', ofStation(s));
  },
};
const openStep = (i) => {
  const on = st.open == i;
  st.open = on ? null : i;
  if (phone() && !on) setLevel('mid'); // the map shows the step
  show('trip');
  if (on) return lookTrip();
  lookStep(steps()[i].look);
  if (small()) toStep();
};
function onClick(e) {
  const b = e.target.closest('button'),
    x = e.target.closest('[data-ex]'),
    s = e.target.closest('#flat [data-stn]');
  if (!e.target.closest('#pop,#time')) pop(0);
  if (!e.target.closest('#langs,#lang')) langs(false);
  if (s) return openStation(+s.dataset.stn);
  if (x) return pickExit(+x.dataset.ex);
  if (!b) return phone() && getLevel() == 'low' && e.target.closest('#sum') ? raise('full') : undefined;
  const d = b.dataset;
  if (d.tab) return openTab(d.tab);
  if (d.ln) return openLine(d.ln);
  if (d.a) return ACT[d.a]();
  if (d.i !== undefined) return choose(st.act || 'to', st.sug[+d.i]);
  if (d.to) return set('to', ofStation(P.byId[d.to]));
  if (d.stn) return openStation(+d.stn);
  if (d.step) return openStep(+d.step);
  if (d.when) return pickMode(d.when);
  if (d.lang) {
    langs(false);
    return speak(d.lang);
  }
  if (d.dep) {
    st.pick = +d.dep;
    st.open = null;
    syncClock();
    show('trip');
    if (M) {
      M.setRoute(legsOf(trip()));
      markMine();
    }
  }
  if (d.way) {
    pickWay(+d.way);
    st.open = null;
    show('trip', true);
  }
  if (d.y !== undefined) openFuture(+d.y);
  if (d.go) rideGo(...d.go.split(',').map(Number));
  if (d.cab !== undefined) {
    setCab(+d.cab);
    if (st.v == 'train') show('train');
  }
  if (d.light) {
    setLight(d.light);
    pop(1);
    setTimeout(tick, 900);
  }
  if (d.fut !== undefined) openFut(+d.fut);
  if (d.fst !== undefined && M) {
    const s = N.fut[st.fut].st[+d.fst];
    M.goTo({ x: s[1], z: s[2], d: 2600, p: 0.75, a: 0 }, still ? 1 : undefined);
  }
}

export function start() {
  document.addEventListener('click', onClick);
  document.addEventListener('pointerdown', (e) => {
    if (st.act && !e.target.closest('#panel')) {
      const v = st.act == 'q' ? 'list' : st.res ? 'trip' : 'home';
      st.act = null;
      document.activeElement?.blur?.();
      show(v);
    }
  });
  makeSearch();
  makeSheet();
  $('out').addEventListener('input', (e) => {
    if (e.target.id == 'q') {
      st.q = e.target.value;
      morph($('sl'), rowsOf(st.q));
      layout();
    }
  });
  $('out').addEventListener('focusin', (e) => {
    if (e.target.id == 'q' && phone()) setLevel('full');
  });
  $('out').addEventListener('keydown', (e) => {
    if (e.target.id == 'q' && e.key == 'Enter' && st.q.trim()) $('sl').querySelector('[data-stn]')?.click();
  }); // Enter opens the first station found
  $('when').addEventListener('change', (e) => {
    if (e.target.id == 'wd' || e.target.id == 'wt') readWhen();
  });
  $('when').addEventListener('focusout', (e) => {
    if (e.target.id == 'wt' && !e.target.value) setTimeout(() => show(st.v)); // left empty: the time it had comes back
  });
  document.addEventListener('keydown', (e) => {
    if (e.key != 'Escape' || $('about').open) return;
    if (!$('pop').hidden) pop(0);
    else if (!$('langs').hidden) langs(false);
    else if (st.v != 'home') back();
  });
  $('time').onclick = () => pop($('pop').hidden);
  $('now').onclick = ACT.live;
  $('lang').onclick = () => langs($('langs').hidden);
  $('pop').addEventListener('input', (e) => {
    if (e.target.id != 'pr') return;
    const m = +e.target.value;
    $('pn').textContent = clk(m * 60);
    $('plive').hidden = false;
    setWhen(st.when?.by ? 'by' : 'at', +e.target.dataset.day, m * 60);
    tick();
  });
  $('zin').onclick = () => M?.glide(0.55);
  $('zout').onclick = () => M?.glide(1.8);
  $('loc').onclick = () => whereAmI(say);
  $('cmp').onclick = () => {
    if (M) {
      M.release();
      M.poke();
      M.goTo({ a: 0 }, 600);
    }
  };
  $('all').onclick = () => {
    if (st.v == 'trip') lookTrip(900);
    else if (!M) return;
    else if (st.v == 'train') back();
    else if (st.v == 'list') lineView(1200);
    else if (st.v == 'line') futureView(st.fut, 900);
    else if (st.v == 'ride') rideView(900);
    else {
      M.unfollow();
      M.poke();
      whole(1500);
    }
  };
  for (const [id, k] of [
    ['zin', 'plus'],
    ['zout', 'minus'],
    ['all', 'all'],
    ['loc', 'me'],
    ['swap', 'swap'],
    ['bk', 'back'],
    ['xfrom', 'x'],
    ['xto', 'x'],
  ])
    $(id).innerHTML = IC[k];
  for (const b of $('tabs').children) b.insertAdjacentHTML('afterbegin', IC[b.dataset.tab]);
  $('now').insertAdjacentHTML('afterbegin', IC.undo);
  let wide = innerWidth;
  addEventListener('resize', () => {
    if (!M) {
      drawFlat(!flat.wide);
      flatRoute();
    }
    const turned = innerWidth != wide;
    wide = innerWidth;
    if (st.v != 'ride') show(st.v);
    if (turned && phone()) setLevel(levelOf(st.v));
    layout();
    if (turned) setTimeout(() => refit(700), 400); // a phone was turned: the same view for the new shape
  });
  new ResizeObserver(layout).observe($('panel'));

  drawFlat();
  if (!openLink()) show('home', true);
  addEventListener('hashchange', () => {
    if (st.ride) endRide(1);
    st.stn = st.train = st.act = null;
    M?.unfollow();
    openLink();
  });
  if (phone() || innerHeight > innerWidth) drawFlat(); // now that the panel has its height
  tick();
  setInterval(tick, 1000);
  setInterval(() => {
    if (st.v == 'ride') rideTick();
  }, 250);
}

import { network, scene, state } from '../state.js';
import { t } from '../i18n/index.js';
import { $, esc, morph, isPhone, isSmall, reducedMotion } from './base.js';
import { icons } from './icons.js';
import { compactHomeHtml, homeHtml, isCompactHome } from './home.js';
import { currentTrip, endName, routeLegs } from './trip.js';
import { actionsHtml, summaryHtml, tripHtml } from './trip-page.js';
import { boardHtml, stationListHtml, trainHtml } from './stations.js';
import { futureLineHtml, futureListHtml } from './future.js';
import { showSuggestions } from './search.js';
import { whenHtml, whenText } from './when.js';
import { exitTags, lookLine, lookTrip, markTripTrains } from './look.js';
import { layout, setLevel } from './sheet.js';
import { drawFlatMap, drawFlatRoute, flatMap } from './flat-map.js';

// tab: the section a view belongs to. level: how far the panel opens for it on a phone
const VIEWS = {
  home: { tab: 'trip', html: () => homeHtml() },
  trip: { tab: 'trip', html: () => tripHtml() },
  ride: { tab: 'trip', html: () => '' },
  stations: { tab: 'stations', level: 'mid', html: () => stationListHtml() },
  station: { tab: 'stations', level: 'mid', html: () => boardHtml() },
  train: { html: () => trainHtml() },
  future: { tab: 'future', level: 'mid', html: () => futureListHtml() },
  line: { tab: 'future', level: 'mid', html: () => futureLineHtml() },
};
export const openLevel = (view) => {
  const { result } = state;
  if (view == 'home') return isCompactHome() ? 'low' : 'mid';
  if (view == 'trip') return !result || result.closed || result.late ? 'mid' : 'low';
  return VIEWS[view].level || 'low';
};

const showTabs = () => {
  for (const button of $('tabs').children)
    if (button.dataset.tab == state.tab) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
};

const briefHtml = () => {
  const name = (end) => `<span>${esc(end ? endName(end) : '')}</span>`;
  return (
    `<button data-a="back" class="bk" aria-label="${t('Back')}">${icons.back}</button>` +
    `<button class="od2" data-a="edit" title="${t('Change start or destination')}">${name(state.from)}${icons.chev}${name(state.to)}</button>` +
    `<button class="chip" data-a="editwhen">${icons.time}<span>${whenText(true)}</span></button>`
  );
};
const showFields = (isTyping) => {
  morph($('when'), isTyping ? '' : whenHtml());
  if (state.activeField) return;
  for (const field of ['from', 'to']) {
    const end = state[field];
    $(field).setAttribute('aria-expanded', false);
    $(field).value = state.locatingField == field ? t('Finding you…') : end ? endName(end) : '';
  }
};
// the form for a trip. Small screens show it as one button or one line until somebody wants to change it
const showForm = (view, isTyping) => {
  const isPlanning = view == 'home' || view == 'trip',
    isBrief = view == 'trip' && !isTyping && !state.editing && isSmall(),
    isCompact = isCompactHome();
  $('ask').hidden = !isCompact;
  morph($('ask'), isCompact ? compactHomeHtml() : '');
  $('plan').hidden = !isPlanning || isBrief || isCompact;
  $('brief').hidden = !isBrief;
  if (isBrief) morph($('brief'), briefHtml());
  $('title').hidden = view == 'trip' || isTyping;
  if (isPlanning) showFields(isTyping);
  for (const field of ['from', 'to']) $('x' + field).hidden = !state[field];
};
export const showSummary = (isVisible = true) => {
  const html = isVisible ? summaryHtml() : '';
  $('sum').hidden = !html;
  morph($('sum'), html);
  morph($('go'), html && actionsHtml());
};
const showPage = (view, isFresh) => {
  const html = VIEWS[view].html();
  if (isFresh || $('sug')) $('out').innerHTML = html;
  else morph($('out'), html);
  if (view == 'stations' && $('q').value != state.query) $('q').value = state.query;
};

const updateFlatMap = (view) => {
  const networkOnly = view != 'future' && view != 'line';
  if (state.city == 'off' && flatMap.networkOnly != networkOnly) drawFlatMap(networkOnly);
  drawFlatRoute();
};
const clearTrip = () => {
  scene.setRoute(null);
  scene.showOnly(null);
  scene.setWalks(null);
  scene.showExit(null);
  scene.openRoof(null);
  scene.setTripRuns(null);
};
const updateScene = (view, sameTrip) => {
  const { stationIndex, exitKey } = state;
  scene.futureYear = view == 'future' ? state.futureYear : view == 'line' ? network.fut[state.futureIndex].year : 0;
  scene.releaseOnDrag = view == 'home';
  scene.slowTurn = view == 'home' && !reducedMotion;
  if (view == 'ride') return;
  scene.cutaway = view == 'station' && exitKey === null && scene.isUnderground(stationIndex);
  if (view == 'trip') {
    if (sameTrip) {
      scene.setRoute(routeLegs(currentTrip()));
      markTripTrains();
    }
    return lookTrip(sameTrip ? 900 : undefined);
  }
  clearTrip();
  scene.setTags(view == 'station' ? exitTags(stationIndex) : null);
  scene.setMarked(view == 'station' ? [stationIndex] : []);
  if (view == 'stations') lookLine();
};

/** change: true starts the view over, "same trip" means that only its time has changed */
export function showView(view, change) {
  const isNew = state.view != view,
    isFresh = isNew || change === true,
    isTyping = Boolean(state.activeField) && (view == 'home' || view == 'trip');
  state.view = view;
  state.tab = VIEWS[view].tab || state.tab;
  if (view != 'home') state.message = null;
  if (isNew) state.editing = false;

  $('panel').hidden = view == 'ride';
  $('panel').dataset.v = view;
  $('panel').classList.toggle('typing', isTyping);
  showTabs();
  showForm(view, isTyping);
  showSummary(view == 'trip' && !isTyping);
  if (isTyping) showSuggestions();
  else showPage(view, isFresh);
  if (isFresh) {
    $('body').scrollTop = 0;
    if (isPhone()) setLevel(openLevel(view));
  }
  const times = $('out').querySelector('.times');
  if (times && (isFresh || change)) times.scrollLeft = state.result?.by ? 9999 : 0;
  layout();
  updateFlatMap(view);
  if (scene && (isFresh || change)) updateScene(view, change == 'same trip');
}

let toastTimer = 0;
export const showToast = (text) => {
  const box = $('say');
  box.textContent = text;
  box.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('on'), 6500);
};
/** Something went wrong: the home page keeps the text, other pages show it for a few seconds */
export const showMessage = (text) => {
  const wasTyping = state.activeField;
  state.activeField = null;
  document.activeElement?.blur?.();
  if (state.view == 'home') {
    state.message = text;
    return showView('home', true);
  }
  if (wasTyping) showView(state.view);
  showToast(text);
};

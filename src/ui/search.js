import { CITY } from '../core/city.js';
import { planner, state } from '../state.js';
import { t, stationName, placeName, lang } from '../i18n/index.js';
import { $, esc, isPhone } from './base.js';
import { icons } from './icons.js';
import { badges, distance } from './format.js';
import { stationEnd, placeEnd, endName, findTrip } from './trip.js';
import { showView, showMessage, showToast } from './view.js';
import { canLocate, locate } from './locate.js';

const POPULAR = CITY.metro.popular,
  WALKABLE = 35; // minutes: beyond that the distance says more

const placeTypes = () => ({
  Area: t('Area'),
  Hospital: t('Hospital'),
  College: t('College'),
  School: t('School'),
  Mall: t('Mall'),
  Park: t('Park'),
  Temple: t('Temple'),
  Hotel: t('Hotel'),
  Theatre: t('Theatre'),
  Cinema: t('Cinema'),
  Stadium: t('Stadium'),
  Museum: t('Museum'),
  Market: t('Market'),
  Office: t('Office'),
  Sight: t('Sight'),
  Airport: t('Airport'),
  'Bus station': t('Bus station'),
  'Railway station': t('Railway station'),
});
const otherField = (field) => (field == 'from' ? 'to' : 'from');
const stopTyping = () => {
  state.activeField = null;
  document.activeElement?.blur?.();
};

const stationDetails = (station) => {
  const name = stationName(station);
  if (name != station.name) return station.name;
  const fullName = station.full.includes(station.name) ? '' : station.full;
  return [lang == 'en' && station.kn, fullName].filter(Boolean).join(', ');
};
const placeDetails = ({ name, type, station, metres, isFar, walk }) => {
  const near = esc(stationName(station)),
    way =
      !isFar && walk <= WALKABLE
        ? t('{n} min walk to {place}', { n: walk, place: near })
        : t('{far} from {place}', { far: distance(metres), place: near });
  return [placeName(name) != name && esc(name), esc(placeTypes()[type] || type), way].filter(Boolean).join(', ');
};
const suggestionRow = (entry, index) => {
  const row = (mark, name, details) =>
    `<button class="row" role="option" id="suggestion-${index}" data-suggestion="${index}" aria-selected="${index == state.highlighted}">` +
    `${mark}<span><b>${name}</b>${details ? `<small>${details}</small>` : ''}</span></button>`;
  const iconMark = (name) => `<span class="badges">${icons[name]}</span>`;
  if (entry.isMe) return row(iconMark('me'), t('Use my location'));
  if (entry.kind == 'place') return row(iconMark('pin'), esc(placeName(entry.name)), placeDetails(entry));
  return row(badges(entry.station.lines), esc(stationName(entry.station)), esc(stationDetails(entry.station)));
};
const popularEntries = (field) => {
  const entries = POPULAR.map((id) => planner.byId[id]).map((station) => ({ kind: 'station', station, name: station.name })),
    other = state[otherField(field)];
  if (field == 'from' && canLocate()) entries.unshift({ isMe: true });
  return entries.filter((entry) => !other || entry.name != other.name);
};
export function showSuggestions() {
  const field = state.activeField,
    input = $(field),
    query = state.locatingField == field ? '' : input.value.trim(),
    isUnchanged = state[field] && query == endName(state[field]);
  state.suggestions = query && !isUnchanged ? planner.search(query, isPhone() ? 6 : 7) : popularEntries(field);
  if (state.highlighted >= state.suggestions.length) state.highlighted = -1;
  const rows = state.suggestions.map(suggestionRow).join('');
  $('page').innerHTML = rows
    ? `<div class="list" role="listbox" id="suggestions" aria-label="${t('Suggestions')}">${rows}</div>`
    : `<p class="note">${t('Nothing found for “{q}”. Try a station or an area.', { q: esc(query) })}</p>`;
  for (const id of ['from', 'to']) {
    $(id).setAttribute('aria-expanded', id == field);
    $(id).removeAttribute('aria-activedescendant');
  }
  if (state.highlighted >= 0) input.setAttribute('aria-activedescendant', 'suggestion-' + state.highlighted);
}

export const setEnd = (field, end) => {
  const other = otherField(field);
  if (state.locatingField == field) state.locatingField = null;
  state[field] = end;
  $(field).value = end ? endName(end) : '';
  state.highlighted = -1;
  if (state.from && state.to) {
    stopTyping();
    return findTrip();
  }
  if (state.locatingField == other) stopTyping();
  showView('home');
  if (end && state.locatingField != other) $(other).focus();
};

// Finding the position can take seconds. Typing or choosing in this field ends the waiting, touching the map does not
let lastRequest = 0;
const useMyLocation = async (field) => {
  const id = ++lastRequest,
    input = $(field),
    other = otherField(field);
  state.locatingField = field;
  input.value = t('Finding you…');
  if (document.activeElement == input) input.select();
  const position = await locate();
  if (id != lastRequest || state.locatingField != field) return;
  state.locatingField = null;
  input.value = state[field] ? endName(state[field]) : '';
  if (state.view != 'home' && state.view != 'trip') return;
  if (position.problem) return state.activeField == other ? showToast(position.problem) : showMessage(position.problem);
  const end = { name: 'My location', isMe: true, isPlace: true, x: position.x, z: position.z };
  if (state.activeField == field || state[other]) return setEnd(field, end);
  // the other end is still open: somebody chooses it right now, or looks around on the map
  state[field] = end;
  input.value = endName(end);
  showView(state.view);
};
export const chooseSuggestion = (field, entry) => {
  if (entry.isMe) useMyLocation(field);
  else setEnd(field, entry.kind == 'station' ? stationEnd(entry.station) : placeEnd(entry));
};

const moveHighlight = (step) => {
  const count = state.suggestions.length;
  if (!count) state.highlighted = -1;
  else if (state.highlighted < 0) state.highlighted = step > 0 ? 0 : count - 1;
  else state.highlighted = (state.highlighted + step + count) % count;
  showSuggestions();
  $('suggestion-' + state.highlighted)?.scrollIntoView({ block: 'nearest' });
};
const confirmField = (field) => {
  const entry = state.suggestions[state.highlighted],
    chosen = state[field];
  if (entry) chooseSuggestion(field, entry);
  else if (chosen && $(field).value.trim() == endName(chosen)) setEnd(field, chosen);
};
const clearField = (field) => {
  state[field] = state.result = null;
  if (state.locatingField == field) state.locatingField = null;
  $(field).value = '';
  showView('home');
  $(field).focus();
};

const makeField = (field) => {
  const input = $(field);
  let justFocused = false; // a click right after the focus would put the cursor in the old text
  input.addEventListener('focus', () => {
    state.activeField = field;
    state.highlighted = -1;
    input.select();
    justFocused = true;
    showView(state.view);
  });
  input.addEventListener('click', () => {
    if (justFocused && input.selectionStart == input.selectionEnd) input.select();
    justFocused = false;
  });
  input.addEventListener('input', () => {
    justFocused = false;
    if (state.locatingField == field) state.locatingField = null;
    state.highlighted = input.value.trim() ? 0 : -1;
    if (!input.value) state[field] = state.result = null;
    if (state.activeField == field) return showSuggestions();
    state.activeField = field; // a message had closed the list, but the field was not left
    showView(state.view);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key == 'ArrowDown' || event.key == 'ArrowUp') {
      event.preventDefault();
      moveHighlight(event.key == 'ArrowDown' ? 1 : -1);
    } else if (event.key == 'Enter' && !event.isComposing) {
      event.preventDefault();
      confirmField(field);
    } else if (event.key == 'Escape') {
      event.stopPropagation();
      state.activeField = state.locatingField = null;
      input.blur();
      showView(state.result ? 'trip' : 'home');
    }
  });
  $('clear-' + field).onclick = () => clearField(field);
};

export function makeSearch() {
  makeField('from');
  makeField('to');
  $('swap').onclick = () => {
    [state.from, state.to] = [state.to, state.from];
    state.activeField = state.locatingField = null;
    if (state.from && state.to) findTrip();
    else showView('home');
  };
}

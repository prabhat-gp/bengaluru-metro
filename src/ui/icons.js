const icon = (shapes) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${shapes}</svg>`;

export const icons = {
  pin: icon('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.4"/>'),
  me: icon(
    '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  ),
  back: icon('<path d="M15 5l-7 7 7 7"/>'),
  x: icon('<path d="M6 6l12 12M18 6L6 18"/>'),
  find: icon('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
  undo: icon('<path d="M4 5v5h5"/><path d="M4.6 10a8 8 0 1 1-.3 5.2"/>'),
  play: icon('<path d="M8 5l11 7-11 7z" fill="currentColor"/>'),
  pause: icon('<path d="M8.5 6v12M15.5 6v12" stroke-width="3.2"/>'),
  next: icon('<path d="M6 6l8 6-8 6z" fill="currentColor"/><path d="M18 6v12"/>'),
  swap: icon('<path d="M8 4v15M4 15l4 4 4-4M16 20V5M12 9l4-4 4 4"/>'),
  plus: icon('<path d="M12 5v14M5 12h14"/>'),
  minus: icon('<path d="M5 12h14"/>'),
  all: icon('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  chev: icon('<path d="M9 5l7 7-7 7"/>'),
  down: icon('<path d="M5 9l7 7 7-7"/>'),
  out: icon('<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12h-9"/>'),
  acc: icon('<circle cx="10" cy="4" r="1.6"/><path d="M10 8v6h6l2.5 5M7.5 11.5a5 5 0 1 0 7 6.5"/>'),
  bus: icon('<rect x="4" y="4" width="16" height="14" rx="3"/><path d="M4 11h16M7 18v2.5M17 18v2.5M8 14.5h.01M16 14.5h.01"/>'),
  auto: icon(
    '<path d="M3 16v-3.5l3-6.5h9.5a4 4 0 0 1 4 3.5L21 13v3h-2.5M9 6v7h11M15.5 16h-6.5"/><circle cx="6.5" cy="17" r="2.2"/><circle cx="17" cy="17" r="2.2"/>',
  ),
  eye: icon(
    '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>',
  ),
  fly: icon('<path d="M21 3L3 10.500l7 3.500 3.500 7z"/><path d="M10 14l5-5"/>'),
  up: icon('<path d="M5 15l7-7 7 7"/>'),
  walk: icon('<circle cx="13" cy="4" r="1.7"/><path d="M10 21l2-6-2.5-2.5L11 8l3 3h3M14 15.5l1.5 5.5M11 8l-3.5 2-.5 3"/>'),
  change: icon('<path d="M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4"/>'),
  web: icon('<path d="M13 5h6v6M19 5l-9 9M10 6H5v13h13v-5"/>'),
  time: icon('<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>'),
  cab: icon('<path d="M4 8h11l5 5v4H4zM13 8v5h7M7.5 20.5h9"/><path d="M8 11.5h1"/>'),
  outside: icon(
    '<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h7A2.5 2.5 0 0 1 16 8.5v7a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 4 15.5zM16 11l4.5-2.5v7L16 13"/>',
  ),
  trip: icon(
    '<circle cx="6" cy="18.5" r="2.5"/><circle cx="18" cy="5.5" r="2.5"/><path d="M8.5 18.5H15a3.25 3.25 0 0 0 0-6.5H9a3.25 3.25 0 0 1 0-6.5h6.5"/>',
  ),
  stations: icon(
    '<rect x="5" y="3" width="14" height="14" rx="3.5"/><path d="M5 11h14M9 21l1.5-4M15 21l-1.5-4M9 14h.01M15 14h.01"/>',
  ),
  future: icon('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4M12 13v4M10 15h4"/>'),
};

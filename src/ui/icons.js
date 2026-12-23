const ic = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

export const IC = {
  pin: ic('<path d="M12 21s-7-6.200-7-11.500a7 7 0 0 1 14 0C19 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.400"/>'),
  me: ic(
    '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.600" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  ),
  back: ic('<path d="M15 5l-7 7 7 7"/>'),
  x: ic('<path d="M6 6l12 12M18 6L6 18"/>'),
  find: ic('<circle cx="11" cy="11" r="6.500"/><path d="M16 16l4.500 4.500"/>'),
  undo: ic('<path d="M4 5v5h5"/><path d="M4.600 10a8 8 0 1 1-.300 5.200"/>'),
  play: ic('<path d="M8 5l11 7-11 7z" fill="currentColor"/>'),
  pause: ic('<path d="M8.500 6v12M15.500 6v12" stroke-width="3.200"/>'),
  next: ic('<path d="M6 6l8 6-8 6z" fill="currentColor"/><path d="M18 6v12"/>'),
  swap: ic('<path d="M8 4v15M4 15l4 4 4-4M16 20V5M12 9l4-4 4 4"/>'),
  plus: ic('<path d="M12 5v14M5 12h14"/>'),
  minus: ic('<path d="M5 12h14"/>'),
  all: ic('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  chev: ic('<path d="M9 5l7 7-7 7"/>'),
  down: ic('<path d="M5 9l7 7 7-7"/>'),
  out: ic('<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12h-9"/>'),
  acc: ic('<circle cx="10" cy="4" r="1.600"/><path d="M10 8v6h6l2.500 5M7.500 11.500a5 5 0 1 0 7 6.500"/>'),
  bus: ic(
    '<rect x="4" y="4" width="16" height="14" rx="3"/><path d="M4 11h16M7 18v2.500M17 18v2.500M8 14.500h.01M16 14.500h.01"/>',
  ),
  auto: ic(
    '<path d="M3 16v-3.500l3-6.500h9.500a4 4 0 0 1 4 3.500L21 13v3h-2.500M9 6v7h11M15.500 16h-6.500"/><circle cx="6.500" cy="17" r="2.200"/><circle cx="17" cy="17" r="2.200"/>',
  ),
  walk: ic(
    '<circle cx="13" cy="4" r="1.700"/><path d="M10 21l2-6-2.500-2.500L11 8l3 3h3M14 15.500l1.500 5.500M11 8l-3.500 2-.5 3"/>',
  ),
  change: ic('<path d="M4 8h13M13 4l4 4-4 4M20 16H7M11 12l-4 4 4 4"/>'),
  web: ic('<path d="M13 5h6v6M19 5l-9 9M10 6H5v13h13v-5"/>'),
  time: ic('<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>'),
  sun: ic(
    '<circle cx="12" cy="12" r="4"/><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400"/>',
  ),
  cab: ic('<path d="M4 8h11l5 5v4H4zM13 8v5h7M7.500 20.500h9"/><path d="M8 11.500h1"/>'),
  outside: ic(
    '<path d="M4 8.500A2.500 2.500 0 0 1 6.500 6h7A2.500 2.500 0 0 1 16 8.500v7a2.500 2.500 0 0 1-2.500 2.500h-7A2.500 2.500 0 0 1 4 15.500zM16 11l4.500-2.500v7L16 13"/>',
  ),
  trip: ic(
    '<circle cx="6" cy="18.500" r="2.500"/><circle cx="18" cy="5.500" r="2.500"/><path d="M8.500 18.500H15a3.250 3.250 0 0 0 0-6.500H9a3.250 3.250 0 0 1 0-6.500h6.500"/>',
  ),
  stations: ic(
    '<rect x="5" y="3" width="14" height="14" rx="3.500"/><path d="M5 11h14M9 21l1.500-4M15 21l-1.500-4M9 14h.01M15 14h.01"/>',
  ),
  future: ic('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4M12 13v4M10 15h4"/>'),
};

import { CITY } from '../core/city.js';
import { t } from '../i18n/index.js';
import { esc } from './base.js';
import { lineColour, lineName, duration, LINE_LETTER, inkOn } from './format.js';

const TRACK_LINES = CITY.metro.trackLetters;
const WIDTH = 236,
  ROW_HEIGHT = 32,
  TOP = 18,
  FLOOR_GAP = 40,
  GAP = 3;

// 'P>' is a track of the Purple Line and its direction, '1' a platform, '1|2' one with a track on both sides
const parseItem = (item) =>
  TRACK_LINES[item[0]]
    ? { line: TRACK_LINES[item[0]], isDown: item[1] == '>', width: 17 }
    : { platforms: item.split('|'), width: item.includes('|') ? 72 : 34 };

const trackSvg = (line, isDown, x, y, width) => {
  const centre = x + width / 2,
    middle = y + ROW_HEIGHT / 2,
    tip = isDown ? 3.5 : -3.5;
  return (
    `<rect x="${x}" y="${y}" width="${width}" height="${ROW_HEIGHT}" rx="3" fill="${lineColour(line)}"/>` +
    `<path d="M${centre - 4} ${middle - tip / 2}l4 ${tip}l4 ${-tip}" class="track-arrow" style="stroke:${inkOn(lineColour(line))}"/>`
  );
};
const letterSvg = (line, x, y) =>
  `<rect x="${x - 10}" y="${y - 9}" width="20" height="18" rx="5" fill="${lineColour(line)}"/>` +
  `<text x="${x}" y="${y + 4.8}" class="line-letter" style="fill:${inkOn(lineColour(line))}">${LINE_LETTER[line]}</text>`;

// straight over on one platform, from floor to floor, or under the tracks
const routeSvg = (from, to, samePlatform, floors, bottom) => {
  if (samePlatform) return `<path d="M${from.x} ${from.y + ROW_HEIGHT / 2}h${to.x > from.x ? 13 : -13}" class="way straight"/>`;
  if (floors) {
    const down = from.floor < to.floor ? 1 : -1,
      y0 = down > 0 ? from.y + ROW_HEIGHT : from.y,
      y1 = down > 0 ? to.y : to.y + ROW_HEIGHT;
    return `<path d="M${from.x} ${y0 + down * 3}C${from.x} ${y0 + down * 24} ${to.x} ${y1 - down * 26} ${to.x} ${y1 - down * 4}" class="way"/>`;
  }
  const y = bottom + 34,
    turn = to.x > from.x ? 8 : -8;
  return `<path d="M${from.x} ${bottom + 3}V${y - 8}Q${from.x} ${y} ${from.x + turn} ${y}H${to.x - turn}Q${to.x} ${y} ${to.x} ${y - 8}V${bottom + 5}" class="way"/>`;
};

/** The platforms and tracks as you pass them from left to right, one row for each floor, and the way across */
export function platformPicture({ layout, samePlatform, floors }, fromPlatform, toPlatform) {
  if (!layout) return '';
  const twoFloors = layout.length > 1,
    spots = {};
  let svg = '';
  layout.forEach((items, floor) => {
    const row = items.map(parseItem),
      left = (WIDTH - row.reduce((sum, { width }) => sum + width + GAP, -GAP)) / 2 + (twoFloors ? 10 : 0),
      y = TOP + floor * (ROW_HEIGHT + FLOOR_GAP),
      trackCentres = {};
    let x = left;
    for (const { line, isDown, platforms, width } of row) {
      if (line) {
        svg += trackSvg(line, isDown, x, y, width);
        (trackCentres[line] ??= []).push(x + width / 2);
      } else {
        svg += `<rect x="${x}" y="${y}" width="${width}" height="${ROW_HEIGHT}" rx="6" class="platform"/>`;
        const share = width / platforms.length;
        platforms.forEach((platform, i) => {
          spots[platform] = { x: x + share * (i + 0.5), y, floor, width: share, isShared: platforms.length > 1, isRight: i > 0 };
        });
      }
      x += width + GAP;
    }
    for (const line in trackCentres) {
      const centres = trackCentres[line];
      svg += twoFloors
        ? letterSvg(line, left - 18, y + ROW_HEIGHT / 2)
        : letterSvg(line, centres.reduce((a, b) => a + b) / centres.length, y + ROW_HEIGHT + 14);
    }
  });

  for (const platform in spots) {
    const { x, y, width, isRight } = spots[platform],
      isFrom = platform == fromPlatform,
      isTo = platform == toPlatform,
      textX = samePlatform && isFrom ? x + (isRight ? 8 : -8) : x;
    if (isFrom || isTo)
      svg += `<rect x="${x - width / 2 + 2}" y="${y + 2}" width="${width - 4}" height="${ROW_HEIGHT - 4}" rx="5" class="${isTo ? 'to' : 'from'}"/>`;
    svg += `<text x="${textX}" y="${y + ROW_HEIGHT / 2 + 5.5}" class="number${isTo ? ' on-dark' : isFrom ? '' : ' other'}">${platform}</text>`;
  }

  const from = spots[fromPlatform],
    to = spots[toPlatform];
  if (!from || !to) return '';
  const caption = ({ x, y, floor, isShared, isRight }, text) => {
    const aside = isShared && samePlatform,
      anchor = aside ? (isRight ? 'start' : 'end') : 'middle';
    return `<text x="${aside ? x + (isRight ? -9 : 9) : x}" y="${twoFloors && floor ? y + ROW_HEIGHT + 14 : y - 6}" class="caption" style="text-anchor:${anchor}">${text}</text>`;
  };
  const bottom = twoFloors ? TOP + ROW_HEIGHT * 2 + FLOOR_GAP : TOP + ROW_HEIGHT;
  svg += routeSvg(from, to, samePlatform, floors, bottom) + caption(from, t('Get off')) + caption(to, t('Board'));

  const height = bottom + (samePlatform ? 26 : twoFloors ? 18 : 40),
    platformsOf = (items) => items.filter((item) => !TRACK_LINES[item[0]]).flatMap((item) => item.split('|')),
    inWords = layout.map((items) => platformsOf(items).join(', ')).join('; '),
    label = esc(t('Platforms from left to right: {x}', { x: inWords }));
  return (
    `<svg class="platforms" viewBox="0 0 ${WIDTH} ${height}" role="img" aria-label="${label}">` +
    `<defs><marker id="arrow-head" viewBox="0 0 8 8" refX="5" refY="4" markerWidth="4.500" markerHeight="4.500" orient="auto">` +
    `<path d="M0 0L8 4L0 8z" class="arrow-head"/></marker></defs>${svg}</svg>`
  );
}

export const crossingText = ({ samePlatform, floors, layout }) => {
  if (samePlatform) return t('walk straight across');
  if (floors > 0) return t('go up one floor');
  if (floors < 0) return t('go down one floor');
  return layout ? t('stairs down, across and up again') : t('follow the signs');
};
export const changeText = (previous, next) => {
  const { change } = next,
    values = { a: esc(previous.exitPlatform), b: esc(next.platform), line: lineName(next.line) };
  if (change.samePlatform)
    return t(
      'Get off at <b>platform {a}</b>. The {line} is on the other side of the same platform, <b>platform {b}</b>: walk straight across.',
      values,
    );
  const text = t('Get off at <b>platform {a}</b>. The {line} leaves from <b>platform {b}</b>: {how}, about {time}.', {
    ...values,
    how: crossingText(change),
    time: duration(change.seconds),
  });
  return change.floors ? `${text} ${t('Follow the signs to the stairs.')}` : text;
};

/* Changing trains: where this train leaves you, where the next one leaves, and how to get across.
   The picture lists platforms and tracks as you pass them from left to right, one row for each floor. */
import { t } from '../i18n/index.js';
import { esc } from './base.js';
import { colour, lineName, dur, LETTER, inkOn } from './format.js';

const TRACK = { P: 'PURPLE', G: 'GREEN', Y: 'YELLOW', K: 'PINK' };

export function picture({ side, same, up }, off, on) {
  if (!side) return '';
  const W = 236,
    H = 32,
    rows = side.map((r) =>
      r.map((q) =>
        TRACK[q[0]] ? { k: TRACK[q[0]], dn: q[1] == '>', w: 17 } : { p: q.split('|'), w: q.includes('|') ? 72 : 34 },
      ),
    ),
    two = rows.length > 1,
    pos = {};
  let o = '';
  rows.forEach((r, n) => {
    let x = (W - r.reduce((a, q) => a + q.w + 3, -3)) / 2 + (two ? 10 : 0),
      y = 18 + n * (H + 40);
    const mid = {},
      x0 = x;
    for (const q of r) {
      if (q.k) {
        const c = x + q.w / 2,
          m = y + H / 2,
          d = q.dn ? 3.5 : -3.5,
          ink = inkOn(colour(q.k));
        o += `<rect x="${x}" y="${y}" width="${q.w}" height="${H}" rx="3" fill="${colour(q.k)}"/><path d="M${c - 4} ${m - d / 2}l4 ${d}l4 ${-d}" class="ar" style="stroke:${ink}"/>`;
        (mid[q.k] = mid[q.k] || []).push(c);
      } else {
        o += `<rect x="${x}" y="${y}" width="${q.w}" height="${H}" rx="6" class="pl"/>`;
        q.p.forEach((p, i) => {
          const w = q.w / q.p.length;
          pos[p] = { x: x + w * (i + 0.5), y, n, i, of: q.p.length, w };
        });
      }
      x += q.w + 3;
    }
    // the letter of each line next to its tracks
    for (const k in mid) {
      const x = two ? x0 - 18 : mid[k].reduce((a, b) => a + b) / mid[k].length,
        yy = two ? y + H / 2 : y + H + 14;
      o += `<rect x="${x - 10}" y="${yy - 9}" width="20" height="18" rx="5" fill="${colour(k)}"/><text x="${x}" y="${yy + 4.8}" class="le" style="fill:${inkOn(colour(k))}">${LETTER[k]}</text>`;
    }
  });
  for (const p in pos) {
    const q = pos[p],
      me = p == off || p == on;
    if (me)
      o += `<rect x="${q.x - q.w / 2 + 2}" y="${q.y + 2}" width="${q.w - 4}" height="${H - 4}" rx="5" class="${p == on ? 'to' : 'fr'}"/>`;
    o += `<text x="${same && p == off ? q.x + (q.i ? 8 : -8) : q.x}" y="${q.y + H / 2 + 5.5}" class="no${p == on ? ' in' : me ? '' : ' of'}">${p}</text>`;
  }
  const a = pos[off],
    b = pos[on];
  if (!a || !b) return '';
  const low = two ? 18 + H * 2 + 40 : 18 + H,
    say = (q, w, under) =>
      `<text x="${q.of > 1 && same ? q.x + (q.i ? -9 : 9) : q.x}" y="${under ? q.y + H + 14 : q.y - 6}" class="tk b" style="text-anchor:${q.of > 1 && same ? (q.i ? 'start' : 'end') : 'middle'}">${w}</text>`;
  // the way across: straight over on one platform, under the tracks on one floor, or from floor to floor
  if (same) o += `<path d="M${a.x} ${a.y + H / 2}h${b.x > a.x ? 13 : -13}" class="go s"/>`;
  else if (up) {
    const y0 = a.n < b.n ? a.y + H : a.y,
      y1 = a.n < b.n ? b.y : b.y + H,
      d = a.n < b.n ? 1 : -1;
    o += `<path d="M${a.x} ${y0 + d * 3}C${a.x} ${y0 + d * 24} ${b.x} ${y1 - d * 26} ${b.x} ${y1 - d * 4}" class="go"/>`;
  } else {
    const y = low + 34,
      s = b.x > a.x ? 8 : -8;
    o += `<path d="M${a.x} ${low + 3}V${y - 8}Q${a.x} ${y} ${a.x + s} ${y}H${b.x - s}Q${b.x} ${y} ${b.x} ${y - 8}V${low + 5}" class="go"/>`;
  }
  o += say(a, t('Get off'), two && a.n) + say(b, t('Board'), two && b.n);
  const h = low + (same ? 26 : two ? 18 : 40),
    words = side
      .map((r) =>
        r
          .filter((q) => !TRACK[q[0]])
          .join(', ')
          .replace(/\|/g, ', '),
      )
      .join('; ');
  return (
    `<svg class="px" viewBox="0 0 ${W} ${h}" role="img" aria-label="${esc(t('Platforms from left to right: {x}', { x: words }))}">` +
    `<defs><marker id="ah" viewBox="0 0 8 8" refX="5" refY="4" markerWidth="4.500" markerHeight="4.500" orient="auto"><path d="M0 0L8 4L0 8z" class="hd"/></marker></defs>${o}</svg>`
  );
}

export const across = (c) =>
  c.same
    ? t('walk straight across')
    : c.up > 0
      ? t('go up one floor')
      : c.up < 0
        ? t('go down one floor')
        : c.side
          ? t('stairs down, across and up again')
          : t('follow the signs');
// p: the leg you arrive on, l: the one that goes on
export const chgText = (p, l) =>
  l.chg.same
    ? t(
        'Get off at <b>platform {a}</b>. The {line} is on the other side of the same platform, <b>platform {b}</b>: walk straight across.',
        {
          a: esc(p.off),
          b: esc(l.pf),
          line: lineName(l.line),
        },
      )
    : t('Get off at <b>platform {a}</b>. The {line} leaves from <b>platform {b}</b>: {how}, about {time}.', {
        a: esc(p.off),
        b: esc(l.pf),
        line: lineName(l.line),
        how: across(l.chg),
        time: dur(l.chg.t),
      });

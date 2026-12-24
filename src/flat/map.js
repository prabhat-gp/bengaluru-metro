/* The flat map: on screen at once while the city loads, and instead of it where 3D cannot run. */
import { N, P, S, M, st } from '../state.js';
import { $, esc, phone, inset } from '../ui/base.js';
import { t, stn } from '../i18n/index.js';
import { trip, ends, nameOf } from '../ui/trip.js';
import { panelBox } from '../ui/sheet.js';
import { room } from '../ui/look.js';

export const flat = { k: 1, wide: false, box: [0, 0, 1, 1] };
const line = (a) => {
  let o = '';
  for (let i = 0; i < a.length; i += 2) o += a[i] + ',' + a[i + 1] + ' ';
  return o;
};

// net: only the network. Otherwise the whole district, which is what the 3D view starts from
export function drawFlat(net) {
  const D = N.district,
    xs = net ? S.map((s) => s.x) : D.filter((v, i) => i % 2 == 0),
    zs = net ? S.map((s) => s.z) : D.filter((v, i) => i % 2),
    pad = net ? 2600 : 3400,
    x0 = Math.min(...xs) - pad,
    z0 = Math.min(...zs) - pad,
    w = Math.max(...xs) + pad * (net ? 2 : 1) - x0,
    h = Math.max(...zs) + pad - z0,
    e = $('flat');
  const s = { left: '', top: '', width: '', height: '' };
  if (phone())
    s.height = panelBox().top - 72 - inset('t') + 'px'; // from below the clock down to the credits above the panel
  else if (innerHeight > innerWidth) {
    const f = room(0, 20).free; // a tablet held upright
    Object.assign(s, { left: f.l + 'px', top: f.t + 'px', width: f.r - f.l + 'px', height: f.b - f.t + 'px' });
  }
  Object.assign(e.style, s);
  const r = e.getBoundingClientRect();
  e.setAttribute('viewBox', `${x0} ${z0} ${w} ${h}`);
  const k = Math.max(w / r.width, h / r.height),
    mx = 70,
    mz = 2676,
    word = (s, x, z, a, c = '') =>
      `<text class="${c}" x="${x}" y="${z}" text-anchor="${a}" style="font-size:${k * 13}px;stroke-width:${k * 3.5}px">${esc(s)}</text>`;
  const L = Math.min(...xs),
    R = Math.max(...xs);
  e.innerHTML =
    `<polygon points="${line(D)}" class="area" stroke-width="${k * 1.6}"/>` +
    (net
      ? ''
      : word(t('North'), mx, Math.min(...zs) - 1500 + k * 4, 'middle', 'dir') +
        word(t('South'), mx, Math.max(...zs) + 2300 + k * 4, 'middle', 'dir') +
        (phone()
          ? word(t('East'), R + k * 2, mz, 'end', 'dir') + word(t('West'), L - k * 2, mz, 'start', 'dir')
          : word(t('East'), R + 3400, mz + k * 4, 'middle', 'dir') + word(t('West'), L - 3400, mz + k * 4, 'middle', 'dir'))) +
    Object.values(N.lines)
      .map(
        (l) =>
          `<polyline points="${line(l.path)}" fill="none" stroke="${l.c}" stroke-width="${k * 5}" stroke-linejoin="round" class="fl"/>`,
      )
      .join('') +
    '<g id="fr"></g>' +
    S.map(
      (s) =>
        `<circle cx="${s.x}" cy="${s.z}" r="${k * (s.lines.length > 1 ? 6 : 3)}" fill="#fff" stroke="${s.lines.length > 1 ? '#15181d' : N.lines[s.lines[0]].c}" stroke-width="${k * 1.6}"/>`,
    ).join('') +
    '<g id="ft"></g>' +
    '<g id="fp"></g>' +
    (phone() || !net
      ? ['KGWA', 'WHTM', 'CLGA', 'BIET', 'GTGR', 'BMSD', 'RVR']
      : ['KGWA', 'WHTM', 'CLGA', 'BIET', 'APTS', 'BMSD', 'GTGR', 'MAGR', 'ETCT', 'YPM', 'RVR']
    )
      .map((i) => P.byId[i])
      .map((s) => {
        const left = s.x + k * (18 + stn(s).length * 7.5) > x0 + w; // no room to the right of it
        return `<g data-of="${s.i}">${word(stn(s), s.x + k * (left ? 6 : 10), s.z + k * (left ? 20 : 4), left ? 'end' : 'start')}</g>`;
      })
      .join('') +
    S.map((s) => `<circle data-stn="${s.i}" cx="${s.x}" cy="${s.z}" r="${k * 11}" fill="#0000"/>`).join('');
  Object.assign(flat, { k, wide: !net, box: [x0 + w / 2, z0 + h / 2, w, h] });
}

// the trip or the future lines on top of it
export function flatRoute() {
  const g = $('fr');
  if (!g || M) return;
  const j = st.v == 'trip' && trip(),
    k = flat.k,
    dash = (p, a) => `<polyline points="${p}" fill="none" stroke-linejoin="round" stroke-linecap="round" ${a}/>`;
  // the walk, bus or auto at either end, and the place itself
  const road =
    st.v != 'trip' || !st.res
      ? ''
      : [st.from, st.to]
          .map((o, i) =>
            !o.place
              ? ''
              : P.trace(ends()[i], o)
                  .map(({ mode, p }) =>
                    dash(
                      p.map((q) => q[0] + ',' + q[1]).join(' '),
                      mode == 'walk'
                        ? `stroke="#15181d" stroke-width="${k * 3}" stroke-dasharray="0 ${k * 5}"`
                        : `stroke="#2f7df6" stroke-width="${k * 5}"`,
                    ),
                  )
                  .join(''),
          )
          .join('');
  for (const e of $('flat').querySelectorAll('.fl')) e.setAttribute('opacity', j ? 0.25 : 1);
  const marks = st.v == 'trip' && (st.res || st.foot) ? [st.from, st.to].filter((o) => o.place) : [];
  const future = st.v == 'line' ? [N.fut[st.fut]] : st.v == 'future' ? N.fut.filter((f) => f.year <= st.year) : [];
  const at = st.v == 'stn' && S[st.stn];
  // the two places, over everything else. The lower one has its name below
  $('fp').innerHTML = marks
    .map((o) => {
      const low = marks.length > 1 && o.z == Math.max(...marks.map((m) => m.z)),
        y = o.z + k * (low ? 23 : -12);
      return `<circle cx="${o.x}" cy="${o.z}" r="${k * 6}" fill="#d93a3a" stroke="#fff" stroke-width="${k * 2}"/><text x="${o.x}" y="${y}" text-anchor="middle" style="font-size:${k * 14}px;stroke-width:${k * 5}px">${esc(nameOf(o))}</text>`;
    })
    .join('');
  // station names step aside for them, and for one another
  const box = (e) => {
      const b = e.getBBox();
      return [b.x, b.y, b.x + b.width, b.y + b.height];
    },
    taken = [...$('fp').children].map(box);
  for (const e of $('flat').querySelectorAll('[data-of]')) {
    e.style.display = '';
    const a = box(e);
    if (taken.some((b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1])) e.style.display = 'none';
    else taken.push(a);
  }
  g.innerHTML =
    (at ? `<circle cx="${at.x}" cy="${at.z}" r="${k * 11}" fill="none" stroke="#15181d" stroke-width="${k * 3}"/>` : '') +
    future
      .map((f) => dash(line(f.path), `stroke="${f.c}" stroke-width="${k * 4}" stroke-dasharray="${k * 7} ${k * 6}"`))
      .join('') +
    (j
      ? j.legs
          .map((l) => {
            const p = N.lines[l.line].path,
              near = (s) => {
                let b = 0,
                  m = 1e12;
                for (let i = 0; i < p.length; i += 2) {
                  const d = (p[i] - s.x) ** 2 + (p[i + 1] - s.z) ** 2;
                  if (d < m) {
                    m = d;
                    b = i;
                  }
                }
                return b;
              },
              [a, b] = [near(l.from), near(l.to)].sort((x, y) => x - y);
            return dash(line(p.slice(a, b + 2)), `stroke="${N.lines[l.line].c}" stroke-width="${k * 9}"`);
          })
          .join('')
      : '') +
    road;
}

export function flatTrains(n) {
  const g = $('ft');
  if (!g || M) return;
  g.innerHTML = P.running(n.day, n.t)
    .map(({ tr, off }) => {
      const s = n.t + off - tr.t0,
        p = tr.p;
      let i = 0;
      while (i < p.a.length - 2 && p.d[i + 1] <= s) i++;
      const f = Math.max(0, Math.min(1, (s - p.d[i]) / (p.a[i + 1] - p.d[i]))),
        a = S[p.s[i]],
        b = S[p.s[i + 1]];
      return `<circle cx="${a.x + (b.x - a.x) * f}" cy="${a.z + (b.z - a.z) * f}" r="${flat.k * 4.5}" fill="${N.lines[tr.line].c}" stroke="#fff" stroke-width="${flat.k * 2}"/>`;
    })
    .join('');
}

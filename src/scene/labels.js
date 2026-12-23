import * as T from 'three';

/* Words on the map: stations, areas, lakes and parks, signs for exits and doors, which way is north. Also finds out what is under a finger. */
export function makeLabels(K, labelBox) {
  const { N, plan, canvas, small, cam, view, cs, sel, spot, area, futOn, place, drawn, at, CAR } = K,
    V3 = new T.Vector3(),
    o1 = {},
    o2 = {};
  let labT = 0,
    say = { station: (s) => s.name, place: (n) => n[0], side: (n) => n, your: () => 'Your train' };

  /* ---------- signs that stay upright on the screen: exits, start and destination ---------- */
  let tags = [];
  const setTags = (list) => {
    for (const t of tags) t.e.remove();
    tags = (list || []).map((t) => {
      const e = document.createElement('span');
      e.className = 'tg ' + (t.cls || '') + (t.below ? ' dn' : '');
      e.innerHTML = t.html;
      if (t.ex !== undefined) e.dataset.ex = t.ex;
      labelBox.append(e);
      return { y: 5, max: 1e9, ...t, e, tw: 0 };
    });
    labT = 0;
  };

  /* ---------- names. rank decides who comes first when there is not enough room ---------- */
  const ctx = document.createElement('canvas').getContext('2d'),
    FONT = { st: '600 13px', big: '700 14.5px', ar: '600 12px', wa: '600 12px', gr: '600 12px', si: '700 12px', dir: '700 12px' };
  const names = [];
  const addName = (o) => names.push({ y: 0, cls: 'st', ...o, on: 0, side: 0, e: null });
  for (const s of plan.S) {
    const q = spot[s.i].reduce((a, b) => (a[1] > b[1] ? a : b)),
      ends = s.lines.some((k) => N.lines[k].st[0] == s.i || N.lines[k].st.at(-1) == s.i),
      known = ['MAGR', 'IDN', 'ETCT', 'BYPH', 'YPM', 'ITPL', 'BSNK', 'JYN'].includes(s.id);
    addName({
      stn: s,
      text: () => say.station(s),
      x: q[0],
      y: Math.max(q[1], 0) + 6,
      z: q[2],
      rank: s.lines.length > 1 ? 4 : ends ? 3 : known ? 2 : 1,
      cls: s.lines.length > 1 ? 'big' : 'st',
    });
  }
  // which way is which, just outside the edge of the district
  {
    const xs = area.map((q) => q[0]),
      zs = area.map((q) => q[1]),
      b = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)],
      mx = 70,
      mz = 2676; // its middle
    for (const [t, x, z] of [
      ['North', mx, b[2] - 1500],
      ['South', mx, b[3] + 2300],
      ['East', b[1] + 3400, mz],
      ['West', b[0] - 3400, mz],
    ])
      addName({ text: () => say.side(t), x, z, rank: 8, cls: 'dir', mid: 1 });
  }
  N.fut.forEach((f, i) =>
    f.st.forEach((s, j) =>
      addName({
        fut: i,
        text: () => say.place(s),
        x: s[1],
        y: 14,
        z: s[2],
        rank: j == f.st.length - 1 || !j || s[0] == 'Airport' ? 3 : 1,
        cls: 'st fut',
      }),
    ),
  );
  // [shown from, up to] this distance, for ranks 1 to 3
  const REACH = {
    area: [
      [7500, 80000],
      [4200, 27000],
      [1300, 9000],
    ],
    other: [
      [4000, 80000],
      [1500, 30000],
      [900, 9000],
    ],
    sight: [
      [0, 9000],
      [0, 9000],
      [0, 5200],
    ],
  };
  for (const n of K.data.names) {
    const [, , , x, z, r, kind] = n,
      c = kind == 'area' ? 'ar' : kind == 'water' ? 'wa' : kind == 'green' ? 'gr' : kind == 'sight' ? 'si' : 'ar air',
      plain = (s) => s.toLowerCase().replace(/[^a-z]/g, '');
    if (kind == 'area' && plan.S.some((s) => plain(s.name) == plain(n[0]) && Math.hypot(s.x - x, s.z - z) < 5000)) continue; // the station says it already
    addName({
      text: () => say.place(n),
      x,
      z,
      rank: 0.9 - r * 0.2 + (kind == 'area' ? 0 : 0.05),
      cls: c,
      reach: REACH[kind == 'area' || kind == 'sight' ? kind : 'other'][r - 1],
      mid: 1,
    });
  }
  const measure = (l) => {
    l.t = l.text();
    ctx.font = `${FONT[l.cls.split(' ')[0]]} "Anek Latin Variable","Anek Kannada Variable","Anek Devanagari Variable",sans-serif`;
    l.tw = ctx.measureText(l.t).width + 4;
    l.th = l.cls == 'big' ? 20 : 17;
    if (l.e) l.e.textContent = l.t;
  };
  names.forEach(measure);
  // other words for the same names, after the language was changed or a font arrived
  const reword = (s) => {
    if (s) say = { ...say, ...s };
    names.forEach(measure);
    if (yours.e) Object.assign(yours, { w: 0 }).e.textContent = say.your();
    labT = 0;
  };

  const show = (l, v) => {
    if (v && !l.e) {
      l.e = document.createElement('span');
      l.e.className = 'lb ' + l.cls;
      l.e.textContent = l.t;
      labelBox.append(l.e);
    }
    l.on = v;
    if (l.e) l.e.style.display = v ? '' : 'none';
  };
  // where a name can stand: right of its dot, left, above, below. Names of areas stand on their place
  const SIDES = [
    (l, g) => [g, -l.th / 2],
    (l, g) => [-g - l.tw, -l.th / 2],
    (l, g) => [-l.tw / 2, -g - l.th + 2],
    (l, g) => [-l.tw / 2, g - 2],
  ];
  const yours = { e: null, on: 0 };
  // where the person is: a dot, and a circle as wide as the position may be off
  let me = null;
  const setMe = (p) => {
    if (!me && p) {
      const e = document.createElement('span');
      e.className = 'me';
      e.innerHTML = '<i></i>';
      labelBox.append(e);
      me = { e };
    }
    if (me) Object.assign(me, { p });
  };

  const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1],
    signs = () => tags.filter((t) => t.on).map((t) => [t.px - t.tw / 2 - 4, t.py - t.th - 8, t.px + t.tw / 2 + 4, t.py + 4]);
  function draw(now, W, H, inside) {
    const pickNow = now - labT > (cs.fly ? 70 : 160), // more often while the camera moves, or names run into each other
      d = view.d;
    if (pickNow) labT = now;
    for (const l of names) {
      // names that cannot show at this distance cost nothing
      l.s = false;
      if (
        inside ||
        (l.reach && (d < l.reach[0] || d > l.reach[1])) ||
        (l.fut !== undefined && !futOn(l.fut)) ||
        (l.cls == 'dir' && d < 24000)
      )
        continue;
      let { x, z } = l;
      if (l.stn) [x, z] = place(l.stn.i);
      V3.set(x, l.y, z).project(cam);
      l.s = V3.z < 1 && Math.abs(V3.x) < 1.02 && Math.abs(V3.y) < 1.02;
      l.px = ((V3.x + 1) / 2) * W;
      l.py = ((1 - V3.y) / 2) * H;
    }
    for (const t of tags) {
      V3.set(t.x, t.y, t.z).project(cam);
      const v = d < t.max && d > (t.min || 0) && V3.z < 1 && Math.abs(V3.x) < 1.1 && Math.abs(V3.y) < 1.2;
      if (v != t.on) {
        t.on = v;
        t.e.style.display = v ? '' : 'none';
      }
      if (!v) continue;
      if (!t.tw) {
        t.tw = t.e.offsetWidth;
        t.th = t.e.offsetHeight;
      }
      const x = ((V3.x + 1) / 2) * W,
        y = ((1 - V3.y) / 2) * H,
        half = t.tw / 2,
        most = Math.max(0, half - 16), // the point of the sign has to stay under it
        slide = (k) => Math.max(-most, Math.min(most, Math.max(half + 6 - x, Math.min(W - half - 6 - x, k * most)))),
        top = (dn) => y + (dn ? t.th + 14 : 0) - t.th - 7;
      if (pickNow && K.on.avoid) {
        // where a button or the panel would cover the sign, it goes to the other side of its place, or to the left or right of it
        const ok = ([dn, k]) => !K.on.avoid([x + slide(k) - half, top(dn), x + slide(k) + half, top(dn) + t.th]),
          own = !!t.below,
          spots = [0, -1, 1].flatMap((k) => [own, !own].map((dn) => [dn, k])),
          [dn, k] = spots.find(ok) || spots[0];
        if (dn != t.dn) t.e.classList.toggle('dn', (t.dn = dn));
        t.k = k;
      }
      const s = slide(t.k || 0);
      if (s != t.s) t.e.style.setProperty('--s', -(t.s = s).toFixed(1) + 'px');
      t.px = x + s;
      t.py = top(t.dn ?? t.below) + t.th + 7;
      t.e.style.transform = `translate(${(t.px - t.tw / 2).toFixed(1)}px,${(t.py - t.th - 7).toFixed(1)}px)`;
    }
    // the train of this trip, once it is on its way
    let seen = false;
    const t = !inside && !cs.follow && sel.mine.size && d > 900 && drawn.find((q) => q.on && sel.mine.has(q.a.tr));
    if (t) {
      V3.set(t.x, 13, t.z).project(cam);
      if (!yours.e) {
        yours.e = document.createElement('span');
        yours.e.className = 'tg mine';
        yours.e.textContent = say.your();
        labelBox.append(yours.e);
      }
      const x = ((V3.x + 1) / 2) * W,
        y = ((1 - V3.y) / 2) * H,
        w = (yours.w = yours.w || yours.e.offsetWidth) / 2 + 4;
      yours.b = [x - w, y + 18, x + w, y + 52];
      // not over the exit, the start or the destination
      seen =
        V3.z < 1 &&
        x > w &&
        x < W - w &&
        y > 4 &&
        y < H - 50 &&
        !K.on.avoid?.([x - w, y - 12, x + w, y + 50]) &&
        !signs().some((q) => hit(yours.b, q));
      yours.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    }
    if (seen != yours.on && yours.e) {
      yours.on = seen;
      yours.e.style.display = seen ? '' : 'none';
    }
    if (pickNow) {
      const box = signs(),
        free = (b) => (!seen || !hit(yours.b, b)) && !box.some((q) => hit(q, b)) && !K.on.avoid?.(b);
      const list = names.filter((l) => {
        l.k = 0;
        if (!l.s) return false;
        l.r = l.rank;
        if (l.cls == 'dir') return true;
        const far = Math.hypot(l.x - cam.position.x, l.z - cam.position.z);
        if (l.reach) return far < d * 1.9;
        if (l.stn) {
          const on = sel.marked.has(l.stn.i);
          if (sel.only && !sel.only.has(l.stn.i)) return false;
          if (on && (d > 2000 || far < 5000)) l.r = 9;
          else if (sel.only) l.r = l.rank + 4;
          return on || sel.only
            ? far < Math.max(5000, d * 2.6)
            : (l.rank > 2 || (l.rank > 1 && d < 34000) || d < 19000) && far < Math.max(4200, d * 2.4);
        }
        return (l.rank > 2 || d < 19000) && far < Math.max(4200, d * 2.4);
      });
      list.sort((a, b) => b.r - a.r || (b.was || 0) - (a.was || 0) || a.py - b.py);
      let areas = 0;
      for (const l of list) {
        if (l.reach && ++areas > 34) continue;
        const g = l.r > 8.5 ? 15 : l.cls == 'big' ? 13 : 10;
        for (const n of l.mid ? [4] : [l.side, 0, 1, 2, 3]) {
          const [ox, oy] = n == 4 ? [-l.tw / 2, -l.th / 2] : SIDES[n](l, g),
            b = [l.px + ox - 5, l.py + oy - 2, l.px + ox + l.tw + 5, l.py + oy + l.th + 2];
          if (l.cls == 'dir') {
            b[0] = Math.max(8, Math.min(W - l.tw - 16, b[0]));
            b[2] = b[0] + l.tw + 10;
          }
          if (b[0] < 2 || b[2] > W - 2 || !free(b)) continue;
          box.push(b);
          if (!l.mid) box.push([l.px - 7, l.py - 7, l.px + 7, l.py + 7]); // nothing over its dot
          l.k = 1;
          l.side = n == 4 ? 0 : n;
          l.ox = b[0] + 5 - l.px;
          l.oy = oy;
          break;
        }
      }
    }
    for (const l of names) {
      const v = !!(l.k && l.s);
      if (v != !!l.on) show(l, v);
      l.was = v;
      if (v) l.e.style.transform = `translate(${(l.px + l.ox).toFixed(1)}px,${(l.py + l.oy).toFixed(1)}px)`;
    }
    if (me) {
      const { p, e } = me;
      if (p) V3.set(p.x, 1, p.z).project(cam);
      const v = !!p && !inside && V3.z < 1;
      e.style.display = v ? '' : 'none';
      if (v) {
        e.style.transform = `translate(${(((V3.x + 1) / 2) * W).toFixed(1)}px,${(((1 - V3.y) / 2) * H).toFixed(1)}px)`;
        const r = (2 * p.r) / (K.PX.value * Math.hypot(p.x - cam.position.x, cam.position.y, p.z - cam.position.z)),
          c = e.firstChild.style;
        c.width = Math.min(3000, r).toFixed() + 'px';
        c.height = Math.min(3000, r * Math.sin(view.p)).toFixed() + 'px';
        c.display = r > 26 ? '' : 'none';
      }
    }
  }

  /* ---------- what is under the finger ---------- */
  const px2 = (x, y, z) => {
    V3.set(x, y, z).project(cam);
    return V3.z < 1 ? [((V3.x + 1) / 2) * canvas.clientWidth, ((1 - V3.y) / 2) * canvas.clientHeight] : [1e9, 1e9];
  };
  function pick(px, py) {
    if (cs.deep > 0.5) return null;
    let best = null,
      m = small ? 30 : 20;
    const near = view.d < 1500,
      on = (l) =>
        l.on && px > l.px + l.ox - 6 && px < l.px + l.ox + l.tw + 6 && py > l.py + l.oy - 4 && py < l.py + l.oy + l.th + 4;
    for (const l of names) {
      if (l.fut !== undefined && futOn(l.fut)) {
        const a = px2(l.x, 12, l.z),
          e = on(l) ? 0 : Math.hypot(a[0] - px, a[1] - py);
        if (e < m) {
          m = e;
          best = { future: l.fut };
        }
      }
      if (!l.stn || (sel.only && !sel.only.has(l.stn.i) && view.d > 9000)) continue;
      const [x, z] = place(l.stn.i),
        a = px2(x, Math.max(spot[l.stn.i][0][1], 0) + 4, z),
        e = on(l) ? 0 : Math.hypot(a[0] - px, a[1] - py) * (near ? 0.5 : 1);
      if (e < m) {
        m = e;
        best = { station: l.stn.i };
      }
    }
    for (const t of drawn) {
      if (!t.on) continue;
      let a = px2(t.x, t.y + 2, t.z),
        e = Math.hypot(a[0] - px, a[1] - py);
      if (a[0] < 1e8 && view.d < 4000) {
        const h = CAR * 3 * Math.max(1, Math.min(2.6, Math.hypot(t.x - cam.position.x, t.z - cam.position.z) / 1500)),
          p = at(t.l, t.s - h, o1),
          q = px2(p.x, p.y + 2, p.z),
          r = at(t.l, t.s + h, o2),
          u = px2(r.x, r.y + 2, r.z);
        if (q[0] < 1e8 && u[0] < 1e8) {
          const vx = u[0] - q[0],
            vy = u[1] - q[1],
            k = Math.max(0, Math.min(1, ((px - q[0]) * vx + (py - q[1]) * vy) / (vx * vx + vy * vy || 1)));
          e = Math.hypot(q[0] + vx * k - px, q[1] + vy * k - py);
        }
      }
      e *= near ? 0.55 : 0.95;
      if (e < m) {
        m = e;
        best = { train: t.a };
      }
    }
    // a future line anywhere along its way
    if (!best && sel.futYear)
      N.fut.forEach((f, i) => {
        if (!futOn(i)) return;
        let p = null;
        for (let k = 0; k < f.path.length; k += 2) {
          const q = px2(f.path[k], 12, f.path[k + 1]);
          if (p && q[0] < 1e8 && p[0] < 1e8) {
            const vx = q[0] - p[0],
              vy = q[1] - p[1],
              t = Math.max(0, Math.min(1, ((px - p[0]) * vx + (py - p[1]) * vy) / (vx * vx + vy * vy || 1))),
              e = Math.hypot(p[0] + vx * t - px, p[1] + vy * t - py);
            if (e < Math.min(m, 14)) {
              m = e;
              best = { future: i };
            }
          }
          p = q;
        }
      });
    return best;
  }

  return { draw, pick, px2, setTags, setMe, reword };
}

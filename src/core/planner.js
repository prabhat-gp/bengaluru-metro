/* Trip planning for Namma Metro, from door to door. Needs net.json and buses.json: no 3D, no network.
   A new line, extension or bus route is only new data: routes are found from which stations share lines.
   later: { walks, busways }, filled in once these two files are there. */
export function makePlanner(N, B, later = {}) {
  const DAY = 86400,
    IST = 5.5 * 3600;
  const S = N.st.map((s, i) => ({
    i,
    id: s[0],
    name: s[1],
    full: s[2],
    kn: s[3],
    x: s[4],
    z: s[5],
    ug: s[6],
    alias: s[7] || '',
    lines: [],
  }));
  const byId = Object.fromEntries(S.map((s) => [s.id, s]));
  const L = {};
  for (const k in N.lines) {
    L[k] = { k, ...N.lines[k], st: N.lines[k].st.map((i) => S[i]) };
    L[k].st.forEach((s) => s.lines.push(k));
  }
  /* changing trains: from platform a to platform b of a station. Where platforms are is data (N.change), so a new interchange needs no new code.
     t: seconds on foot (our estimate; the feed has no real figures). same: both sides of one platform. up: floors up or down */
  const change = (s, a, b) => {
    const c = N.change?.[s.id];
    if (!c) return { t: 180, up: 0 };
    const q = c.share?.find((q) => q.includes(a) && q.includes(b));
    return q ? { t: q[2], same: 1, up: 0, side: c.side } : { t: c.t, up: (c.floors[b] ?? 0) - (c.floors[a] ?? 0), side: c.side };
  };
  const PEN = (c) => (c.same ? 60 : 180); // a change has to save this many seconds to be worth the trouble
  // minutes between the street and the platform: gates, bag check, stairs (our estimate; the feed says 90 seconds for nearly every station)
  const INSIDE = 2;

  /* ---------- exits, and the walk between them and places (worked out along real streets by build_walks.py) ---------- */
  const EX = S.map(() => []);
  N.ent.forEach(([s, l, x, z, side, acc], k) => EX[s].push({ k, s, l, x, z, side, acc }));
  // foot bridges: "over" the road r, from the station door along p. One exit can come down on both sides of the road, "far" is across it
  for (const o of N.over || []) {
    const e = EX[N.ent[o.k][0]].find((e) => e.k == o.k);
    if (o.shut) {
      e.shut = 1; // a gate that is reported shut at times
      continue;
    }
    const p = Array.from({ length: (o.p?.length || 0) / 2 }, (_, i) => [o.p[i * 2], o.p[i * 2 + 1]]),
      m = p.reduce((m, q, i) => m + (i ? Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
    e.over = { ...o, p, long: m > 60 };
  }
  const exit = (k) => {
    const e = N.ent[k];
    return e ? EX[e[0]].find((q) => q.k == k) : null;
  };
  // which side of the tracks a point near a station is on: 1 or -1
  const beside = (i, x, z) => {
    const s = S[i],
      p = N.lines[s.lines[0]].path;
    let best = [1e18, 0];
    for (let n = 0; n < p.length - 3; n += 2) {
      const [ax, az, bx, bz] = p.slice(n, n + 4),
        u = Math.max(0, Math.min(1, ((s.x - ax) * (bx - ax) + (s.z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2 || 1))),
        d = Math.hypot(s.x - ax - (bx - ax) * u, s.z - az - (bz - az) * u);
      if (d < best[0]) best = [d, Math.sign((z - az) * (bx - ax) - (x - ax) * (bz - az))];
    }
    return best[1];
  };
  // the exits of a station as people count them: one letter is one exit, with every place where it comes down to the street
  const ways = (i) => {
    const g = [];
    for (const e of EX[i]) {
      const id = e.over?.g || e.l || e.k,
        o = g.find((o) => o.id == id);
      if (o) o.ends.push(e);
      else g.push({ id, l: e.l, at: beside(i, e.x, e.z), ends: [e] });
    }
    return g;
  };
  const WIND = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'],
    way = (ax, az, bx, bz) => WIND[(Math.round(Math.atan2(bx - ax, az - bz) / (Math.PI / 4)) + 8) % 8];
  const W = (() => {
    const t = N.walk || '',
      o = [];
    let p = 0;
    const c = () => t.charCodeAt(p++) - 35;
    for (let i = 0; i < N.places.length && p < t.length; i++)
      o.push(
        Array.from({ length: c() }, () => {
          const s = c(),
            e = c();
          return { s, k: EX[s][e]?.k ?? -1, m: c() * 92 + c() };
        }),
      );
    return o;
  })();
  /* the walks and the roads of the buses as lines on the map: walks.bin and busways.bin, which load after the page is usable (see core/data.js).
     For how they are written see build_walks.py and build_buses.py */
  const reader = (b) => {
    let p = 0;
    const num = () => {
        let v = 0,
          k = 0,
          c;
        do {
          c = b[p++];
          v |= (c & 127) << k;
          k += 7;
        } while (c & 128);
        return v;
      },
      step = () => {
        const v = num();
        return v & 1 ? -(v + 1) / 2 : v / 2;
      };
    return {
      some(q, n) {
        let [x, z] = q.at(-1) || [0, 0];
        for (let k = 0; k < n; k++) q.push([(x += step()), (z += step())]);
        return q;
      },
      num,
      next(done) {
        const ref = num(),
          same = ref ? num() : 0,
          n = num(),
          q = this.some(ref ? done[done.length - ref].slice(0, same) : [], n);
        done.push(q);
        return q;
      },
    };
  };
  const half = (v) => {
      const h = v / 2;
      return h % 1 ? 2 * Math.round(h / 2) : h;
    },
    big = (q, k) => (q && q.length > 1 ? q.map((v) => [v[0] * k, v[1] * k]) : null);
  let lines = null,
    roads = null;
  const loadWalks = () => {
    const r = reader(later.walks),
      by = S.map(() => []);
    lines = new Map();
    W.forEach((l, i) => l.forEach((w) => by[w.s].push(i)));
    B?.stop.forEach((q, i) => by[q[0]].push(N.places.length + i));
    by.forEach((l, s) => {
      const done = [];
      for (const i of l) lines.set(s * 1e4 + i, r.next(done));
    });
    RIDES.forEach((d, i) =>
      d.forEach((l) =>
        l.forEach(([k]) => {
          const a = LINK[k].away,
            key = 'b' + a + ',' + i;
          if (!lines.has(key)) lines.set(key, r.some([[half(B.xy[a * 2]), half(B.xy[a * 2 + 1])]], r.num()).slice(1));
        }),
      ),
    );
  };
  const walked = (key) => {
      if (!later.walks) return null;
      if (!lines) loadWalks();
      return big(lines.get(key), 2);
    },
    path = (s, i) => (i === undefined ? null : walked(s * 1e4 + i));
  const busRoad = (k) => {
    if (!later.busways) return null;
    if (!roads) {
      const r = reader(later.busways),
        by = {};
      roads = LINK.map((l) => r.next((by[l.s] = by[l.s] || [])));
    }
    return big(roads[k], 4);
  };
  // one end of a trip as lines, from the station outwards: [{mode, p: points}]. A long way by auto is drawn straight, since its road is not known
  // high: how high the foot bridges of this station are. The way over them is part of the walk
  const trace = (q, o, high = 0) => {
    if (q.mode == 'here' || !o.place) return [];
    const e = exit(q.ex) || q.s,
      to = [o.x, o.z],
      from = [e.x, e.z],
      n = (e.over?.p?.length || 0) - (e.over?.down ?? 0),
      up = (e.over?.p || []).map((p, i) => [...p, i < n ? high : 0.5]).slice(0, -1);
    if (q.mode != 'bus') {
      const p = path(q.s.i, o.i),
        l = p || [from, to];
      if (q.mode == 'walk') return [{ mode: 'walk', p: [...up, ...l], rough: !p }];
      return [...(up.length ? [{ mode: 'walk', p: [...up, from] }] : []), { mode: q.mode, p: l, rough: !p }];
    }
    const a = stopAt(q.bus),
      z = awayAt(q.bus);
    return [
      { mode: 'walk', p: [...up, ...(path(q.s.i, N.places.length + q.bus.stop) || [from, [a.x, a.z]])] },
      { mode: 'bus', p: [[a.x, a.z], ...(busRoad(q.link) || []), [z.x, z.z]] },
      { mode: 'walk', p: (o.i !== undefined && walked('b' + q.bus.away + ',' + o.i)) || [[z.x, z.z], to] },
    ];
  };

  /* ---------- calendar ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  const now = () => {
    const d = new Date(Date.now() + IST * 1000);
    return {
      day: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / 864e5,
      t: d.getUTCHours() * 3600 + d.getUTCMinutes() * 60 + d.getUTCSeconds(),
    };
  };
  const date = (day) => new Date(day * 864e5); // days since 1970, read with the UTC getters
  const key = (day) => {
    const d = date(day);
    return '' + d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate());
  };
  const service = (day) =>
    N.exceptions[key(day)] || ['sunday', 'monday', 'weekday', 'weekday', 'weekday', 'weekday', 'weekday'][date(day).getUTCDay()];

  /* ---------- trips of one kind of day, per line and direction ---------- */
  const cache = {};
  const tripsOf = (svc) =>
    cache[svc] ||
    (cache[svc] = (() => {
      const all = [];
      N.pat.forEach((p, pi) => {
        for (const t of N.svc[svc][pi] || []) all.push({ p, t0: t, t1: t + p.a[p.a.length - 1], line: p.l, dir: p.dir });
      });
      all.sort((a, b) => a.t0 - b.t0);
      return all;
    })());
  N.pat.forEach((p) => {
    p.at = new Map(p.s.map((s, i) => [s, i]));
  });

  // trips of one line, in order of departure, so that a search only looks at the trains around the time it needs
  const byLine = {},
    tripsOn = (svc, k) =>
      byLine[svc + k] ||
      (byLine[svc + k] = (() => {
        const l = tripsOf(svc).filter((t) => t.line == k);
        return { l, run: Math.max(0, ...l.map((t) => t.t1 - t.t0)) };
      })());
  const from0 = (l, t) => {
    let a = 0,
      b = l.length;
    while (a < b) {
      const m = (a + b) >> 1;
      if (l[m].t0 < t) a = m + 1;
      else b = m;
    }
    return a;
  };
  // next train that calls at both stations and can still be caught at t (seconds; may run past midnight). pf: the platform you come from, when changing
  const nextTrip = (svc, k, a, b, t, pf) => {
    const { l, run } = tripsOn(svc, k);
    let best = null,
      bd = Infinity;
    for (let n = from0(l, t - run); n < l.length && l[n].t0 < bd; n++) {
      const tr = l[n],
        i = tr.p.at.get(a),
        j = tr.p.at.get(b);
      if (i === undefined || j === undefined || j <= i) continue;
      const d = tr.t0 + tr.p.d[i];
      if (d < bd && d >= t + (pf ? change(S[a], pf, tr.p.pf[i]).t : 0)) {
        bd = d;
        best = { tr, i, j };
      }
    }
    return best;
  };
  // latest train that still arrives by t, with time to get to platform pf
  const lastTrip = (svc, k, a, b, t, pf) => {
    const { l, run } = tripsOn(svc, k);
    let best = null,
      bd = -Infinity;
    for (let n = from0(l, t) - 1; n >= 0 && l[n].t0 + run > bd; n--) {
      const tr = l[n],
        i = tr.p.at.get(a),
        j = tr.p.at.get(b);
      if (i === undefined || j === undefined || j <= i) continue;
      const d = tr.t0 + tr.p.d[i];
      if (d > bd && tr.t0 + tr.p.a[j] + (pf ? change(S[b], tr.p.pf[j], pf).t : 0) <= t) {
        bd = d;
        best = { tr, i, j };
      }
    }
    return best;
  };

  // every sensible order of lines from a to b, up to three changes, never using a line twice
  const chainsOf = (a, b) => {
    const out = [];
    const walk = (s, used, legs) => {
      for (const k of s.lines) {
        if (used.includes(k)) continue;
        if (b.lines.includes(k)) {
          out.push([...legs, [k, s.i, b.i]]);
          continue;
        }
        if (legs.length < 3)
          for (const x of L[k].st)
            if (x !== s && x.lines.length > 1 && !legs.some((l) => l[1] == x.i)) walk(x, [...used, k], [...legs, [k, s.i, x.i]]);
      }
    };
    walk(a, [], []);
    return out;
  };
  const known = new Map(),
    chains = (a, b) => {
      const k = a.i * 1000 + b.i;
      let c = known.get(k);
      if (!c) known.set(k, (c = chainsOf(a, b)));
      return c;
    };

  const fare = (a, b) => 10 * +N.fares[a * S.length + b];
  // smart card: 5% off at peak, 10% off otherwise, by the time you enter
  const cardFare = (f, svc, t) => {
    const h = (t / 3600) % 24,
      peak = (svc == 'weekday' || svc == 'monday') && ((h >= 8 && h < 12) || (h >= 16 && h < 21));
    return f * (peak ? 0.95 : 0.9);
  };

  // the best way from a to b by metro at time t: earliest arrival, where a change has to be worth it. most: how many trains at most
  function one(a, b, svc, t, most = 4) {
    let best = null;
    for (const c of chains(S[a], S[b])) {
      if (c.length > most) continue;
      let at = t,
        pf = null,
        legs = [];
      for (const [k, u, v] of c) {
        const n = nextTrip(svc, k, u, v, at, pf);
        if (!n) {
          legs = null;
          break;
        }
        legs.push(n);
        at = n.tr.t0 + n.tr.p.a[n.j];
        pf = n.tr.p.pf[n.j];
      }
      if (!legs) continue;
      // leave as late as possible for the same arrival, so nobody waits longer than needed
      for (let i = legs.length - 2; i >= 0; i--) {
        const nx = legs[i + 1];
        legs[i] = lastTrip(svc, ...c[i], nx.tr.t0 + nx.tr.p.d[nx.i], nx.tr.p.pf[nx.i]) || legs[i];
      }
      const z = legs.at(-1),
        arr = z.tr.t0 + z.tr.p.a[z.j],
        dep = legs[0].tr.t0 + legs[0].tr.p.d[legs[0].i],
        chg = legs.map((l, i) => (i ? change(S[c[i][1]], legs[i - 1].tr.p.pf[legs[i - 1].j], l.tr.p.pf[l.i]) : null)),
        cost = chg.reduce((s, q) => s + (q ? PEN(q) : 0), arr);
      if (
        !best ||
        cost < best.cost ||
        (cost == best.cost && (legs.length < best.legs.length || (legs.length == best.legs.length && dep > best.dep)))
      )
        best = { dep, arr, cost, c, chg, legs };
    }
    if (!best) return null;
    const { dep, arr, cost, c, chg, legs } = best;
    // pf: platform where this train leaves, off: platform where you get off it, chg: how you got here from the train before
    return {
      dep,
      arr,
      cost,
      legs: legs.map((l, i) => ({
        line: c[i][0],
        from: S[c[i][1]],
        to: S[c[i][2]],
        dep: l.tr.t0 + l.tr.p.d[l.i],
        arr: l.tr.t0 + l.tr.p.a[l.j],
        pf: l.tr.p.pf[l.i],
        off: l.tr.p.pf[l.j],
        chg: chg[i],
        towards: S[l.tr.p.s.at(-1)],
        stops: l.tr.p.s
          .slice(l.i, l.j + 1)
          .map((s, m) => ({ s: S[s], arr: l.tr.t0 + l.tr.p.a[l.i + m], dep: l.tr.t0 + l.tr.p.d[l.i + m] })),
        trip: l.tr,
      })),
    };
  }

  /* next trips from a to b. Looks at today first and then tomorrow, so late at night you get the first morning train. Just after midnight the last trains of the evening are still running: their day is the day before, and their times go past 24 hours */
  function plan(a, b, day, t, n = 5, most = 4) {
    const out = [];
    if (a == b) return out;
    for (let d = t < 7200 ? -1 : 0; d < 2 && out.length < n; d++) {
      const svc = service(day + d);
      let from = d > 0 ? 0 : t - d * DAY;
      while (out.length < n) {
        const j = one(a, b, svc, from, most);
        if (!j) break;
        j.day = day + d;
        j.fare = fare(a, b);
        j.card = cardFare(j.fare, svc, j.dep);
        out.push(j);
        from = j.dep + 1;
      }
      if (out.length) break;
    }
    return out;
  }

  // a planned station that will be much closer to a place than today's nearest one, m metres away
  const soon = (x, z, m) => {
    let b = null;
    if (m > 1000)
      for (const [i, f] of N.fut.entries())
        for (const s of f.st) {
          const d = Math.hypot(s[1] - x, s[2] - z);
          if (d < 2200 && d < m * 0.5 && (!b || f.year < b.year || (f.year == b.year && d < b.m)))
            b = { i, name: f.name, year: f.year, m: d };
        }
    return b;
  };

  /* ---------- door to door ----------
     Any station can be the right one to start from or to get off at, and the rest can be a walk, a bus or an auto. All of them are compared, by one figure:
     the minutes until you are there, plus extra minutes for what people like less (walking far, waiting, changing, paying). Rides on the road are estimates */
  const calm = (day) => ['sunday', 'holiday'].includes(service(day)) || date(day).getUTCDay() == 6,
    hour = (t) => (((t / 3600) % 24) + 24) % 24;
  // km/h of a car here. TomTom measured 16.6 on average in 2025, 14.6 in the morning rush, 13.2 in the evening. A bus also stops
  const SPEED = [
      [6, 30],
      [8, 22],
      [11, 14.6, 19],
      [16.5, 17.5, 19],
      [21, 13.2, 19],
      [22, 22],
      [24, 30],
    ],
    BUS = 0.75,
    speed = (day, t) => {
      const h = hour(t),
        q = SPEED.find((q) => h < q[0]);
      return (calm(day) && q[2]) || q[1];
    };
  const onRoad = (km, v) => (60 * (Math.min(km, 10) + Math.max(0, km - 10) / 3)) / v; // minutes. Long ways use faster roads
  const autoFare = (km, t) => Math.round((36 + 18 * Math.max(0, km - 2)) * (hour(t) >= 22 || hour(t) < 5 ? 1.5 : 1)); // the official fare since August 2025
  const tired = (w) => 0.3 * w + 0.5 * Math.max(0, w - 12) + 1.2 * Math.max(0, w - 25),
    FIND = 4; /* minutes to find an auto */

  // buses.js: links between a stop at a station and a stop near places. See build_buses.py
  const num = (t, i) => (t.charCodeAt(i) - 35) * 92 + t.charCodeAt(i + 1) - 35,
    one1 = (t, i) => t.charCodeAt(i) - 35;
  const LINK = [],
    RIDES = [];
  if (B) {
    for (let i = 0; i < B.link.length;) {
      const t = B.link,
        n = one1(t, i + 14),
        stop = num(t, i),
        away = num(t, i + 2),
        f = EX[B.stop[stop][0]][one1(B.foot, stop * 3)];
      LINK.push({
        stop,
        away,
        s: B.stop[stop][0],
        km: num(t, i + 4) / 20,
        every: one1(t, i + 6),
        eve: one1(t, i + 7),
        lo: 14400 + one1(t, i + 8) * 900,
        hi: 14400 + one1(t, i + 9) * 900,
        fare: [num(t, i + 10), num(t, i + 12)],
        ex: f ? f.k : -1,
        w: Math.max(1, Math.round(num(B.foot, stop * 3 + 1) / 75)),
        nums: Array.from({ length: n }, (_, k) => B.num[num(t, i + 15 + k * 2)]),
      });
      i += 15 + n * 2;
    }
    for (let p = 0, i = 0; p < N.places.length; p++) {
      RIDES.push(
        [0, 1].map(() =>
          Array.from({ length: one1(B.plan, i++) }, () => {
            const q = [num(B.plan, i), one1(B.plan, i + 2)];
            i += 3;
            return q;
          }),
        ),
      );
    }
  }
  const stopAt = (l) => ({ name: B.stop[l.stop][3], x: B.stop[l.stop][1], z: B.stop[l.stop][2] }),
    awayAt = (l) => ({ name: B.away[l.away], x: B.xy[l.away * 2], z: B.xy[l.away * 2 + 1] });

  // the exit to use for a place, and minutes on foot
  const walkTo = (s, x, z, i) => {
    const w = W[i]?.find((q) => q.s == s.i),
      e = w ? exit(w.k) : EX[s.i].map((e) => ({ ...e, d: Math.hypot(e.x - x, e.z - z) })).sort((p, q) => p.d - q.d)[0],
      m = Math.hypot(s.x - x, s.z - z);
    return { ex: e ? e.k : -1, m, w: w ? Math.max(1, Math.round(w.m / 75)) : walkMin(e ? e.d : m) };
  };
  // every way between a place and the metro: {s: station, mode, w: minutes on foot, km: on the road, ...}. to: 1 for getting to the place, 0 for leaving it
  const WALKABLE = 2600;
  const waysOf = (o, to) => {
    if (o.s) return [{ s: o.s, mode: 'here', w: 0, ex: -1 }];
    const out = [];
    for (const s of S) {
      const q = walkTo(s, o.x, o.z, o.i),
        km = (q.m * 1.3) / 1000;
      if (q.m <= WALKABLE) out.push({ s, mode: 'walk', ...q });
      if (km > 0.8) out.push({ s, mode: 'auto', ...q, w: 0, km });
    }
    // buses are listed by place. Where you stand is not a place: use the buses of one close by
    let i = o.i,
      more = 0;
    if (i === undefined) {
      let b = 500;
      N.places.forEach((p, k) => {
        const d = Math.hypot(p[2] - o.x, p[3] - o.z);
        if (d < b && RIDES[k]?.[to ? 0 : 1].length) {
          b = d;
          i = k;
        }
      });
      more = walkMin(b);
    }
    for (const [k, w] of RIDES[i]?.[to ? 0 : 1] || []) {
      const l = LINK[k];
      out.push({
        s: S[l.s],
        mode: 'bus',
        w: l.w + w + more,
        w1: l.w,
        w2: w + more,
        km: l.km,
        ex: l.ex,
        m: Math.hypot(S[l.s].x - o.x, S[l.s].z - o.z),
        link: k,
        bus: l,
      });
    }
    return out;
  };
  const inside = (q) => (q.mode == 'here' ? 0 : INSIDE),
    lead = (q) => (q.min + inside(q)) * 60; // seconds between the door and the platform
  // the same at a time of day: minutes in all, and "extra", the minutes it feels longer than it is. Null when no bus runs
  const timed = (q, day, t) => {
    if (q.mode == 'here') return { ...q, min: 0, extra: 0 };
    if (q.mode == 'walk') return { ...q, min: q.w, extra: tired(q.w) };
    const v = speed(day, t);
    if (q.mode == 'auto') {
      const ride = onRoad(q.km, v),
        f = autoFare(q.km, t);
      return { ...q, min: FIND + ride, ride, fare: [f, f], extra: 5 + 0.3 * f };
    }
    let h = hour(t) * 3600;
    if (h < 14400) h += DAY;
    const every = h >= 75600 ? q.bus.eve : h < 25200 ? q.bus.every * 2 : q.bus.every;
    if (!every || h < q.bus.lo || h > q.bus.hi) return null;
    const wait = Math.max(1, 0.6 * every),
      ride = onRoad(q.km, v * BUS);
    return {
      ...q,
      min: q.w + wait + ride,
      ride,
      wait,
      every,
      fare: q.bus.fare,
      extra: 4 + tired(q.w) + 0.3 * wait + 0.25 * ride,
    };
  };
  const least = (q, v) =>
    q.mode == 'here'
      ? 0
      : q.mode == 'walk'
        ? q.w + tired(q.w)
        : q.mode == 'auto'
          ? FIND + onRoad(q.km, v) + 5 + 0.3 * (36 + 18 * Math.max(0, q.km - 2))
          : q.w + 5 + tired(q.w) + 0.3 + 1.25 * onRoad(q.km, v * BUS); // never more than the real figure when nobody drives faster than v

  // the quickest metro ride between any two stations at any time of any day, in seconds, with the least trouble a change can be. No real trip is better
  const quick = (() => {
    const n = S.length,
      D = new Float64Array(n * n).fill(Infinity);
    for (const p of N.pat)
      for (let i = 0; i < p.s.length; i++)
        for (let j = i + 1; j < p.s.length; j++) {
          const k = p.s[i] * n + p.s[j];
          D[k] = Math.min(D[k], p.a[j] - p.d[i]);
        }
    for (const x of S)
      if (x.lines.length > 1) {
        const c = N.change?.[x.id],
          m = c ? Math.min(c.t + 180, ...(c.share || []).map((q) => q[2] + 60)) : 360;
        for (let a = 0; a < n; a++)
          for (let b = 0; b < n; b++) {
            const v = D[a * n + x.i] + m + D[x.i * n + b];
            if (v < D[a * n + b] && a != b) D[a * n + b] = v;
          }
      }
    return D;
  })();

  /* The metro does the travelling. A bus or an auto only closes the gap between a door and a station near it, so the road part of a trip has a limit in km:
     what the two gaps need, or half of the whole way if that is more. Without it the "best" trip late at night is an auto across the city */
  const byRoad = (q) => (q.mode == 'bus' || q.mode == 'auto' ? (q.m * 1.3) / 1000 : 0),
    gap = (o) => (o.s ? 0 : (nearest(o.x, o.z)[0].m * 1.3) / 1000);

  /* the best trip from A to Z (stations as {s}, places as {x, z, i}), exactly: pairs of stations are tried in the order of the least they could cost, until no pair left can win.
     only: limits for finding other ways, {a, z: which ways are allowed at either end, most: trains, max: km by road} */
  const solve = (T, only = {}) => {
    const { A, Z, day, t } = T,
      n = S.length,
      most = only.most || 4,
      max = (only.max ?? T.max) + 1e-6;
    let best = null;
    const a = A.filter((q) => (!only.a || only.a(q)) && byRoad(q) <= max),
      z = S.map(() => []);
    for (const q of Z) if ((!only.z || only.z(q)) && byRoad(q) <= max) z[q.s.i].push(q);
    const end = S.map((_, i) => (z[i].length ? Math.min(...z[i].map((q) => least(q, T.v) + inside(q))) : Infinity)),
      road = S.map((_, i) => Math.min(Infinity, ...z[i].map(byRoad))),
      pairs = [];
    for (const q of a)
      for (let j = 0; j < n; j++) {
        if (byRoad(q) + road[j] > max) continue;
        const c = q.min + q.extra + inside(q) + quick[q.s.i * n + j] / 60 + end[j];
        if (c < 1e6) pairs.push({ q, j, c });
      }
    pairs.sort((x, y) => x.c - y.c);
    T.tried = 0;
    for (const { q, j, c } of pairs) {
      if (best && c > best.cost + 1e-6) break;
      T.tried++;
      const go = t + lead(q),
        key = q.s.i + ',' + j + ',' + go + ',' + most;
      let m = T.memo.get(key);
      if (m === undefined) T.memo.set(key, (m = plan(q.s.i, j, day, go, 1, most)[0] || null));
      if (!m) continue;
      const late = (m.day - day) * DAY;
      for (const y of z[j]) {
        if (byRoad(q) + byRoad(y) > max) continue;
        const e = timed(y, m.day, m.arr + inside(y) * 60);
        if (!e) continue;
        const cost = (late + m.cost - t) / 60 + q.extra + inside(e) + e.min + e.extra;
        const leave = late + m.dep - lead(q);
        if (!best || cost < best.cost - 1e-6 || (cost < best.cost + 1e-6 && leave > best.leave))
          best = { a: q, b: e, j: m, cost, leave }; /* of two equal ones, the one that lets you leave later */
      }
    }
    return best;
  };
  const about = (w, day, t) => ({
    ...w,
    time: ((w.j.day - day) * DAY + w.j.arr - t + lead(w.b)) / 60,
    walk: w.a.w + w.b.w,
    changes: w.j.legs.length - 1,
    fare: w.j.fare + (w.a.fare?.[0] || 0) + (w.b.fare?.[0] || 0),
    sign: [w.a.s.i, w.a.mode, w.b.s.i, w.b.mode, ...w.j.legs.map((l) => l.line)].join(),
  });
  function trip(from, to, day, t, again) {
    const T = {
        day,
        t,
        memo: new Map(),
        A: waysOf(from, 0)
          .map((q) => timed(q, day, t))
          .filter(Boolean),
        Z: waysOf(to, 1),
      },
      hours = (h) => {
        const l = [];
        for (let k = 0; k <= h; k += 0.25) l.push(speed(day + Math.floor((t + k * 3600) / DAY), t + k * 3600));
        return Math.max(...l);
      };
    // the least a road can take depends on how late it gets. Three hours are enough for nearly every trip; if not, look again with the whole day
    const km = (Math.hypot((from.s || from).x - (to.s || to).x, (from.s || from).z - (to.s || to).z) * 1.3) / 1000,
      need = 1.25 * (gap(from) + gap(to)) + 2.5;
    T.max = Math.max(need, km * 0.5);
    T.v = hours(3);
    let m = solve(T);
    if (!m || m.cost > 180) {
      T.v = 30;
      m = solve(T);
    }
    const tried = T.tried;
    // without the metro: one ride or walk all the way
    const direct = {
      km,
      walk: Math.max(1, Math.round((km * 1000) / 75)),
      auto: FIND + onRoad(km, speed(day, t)),
      fare: autoFare(km, t),
    };
    // no trains at this hour: the trip is planned for the first ones of the morning. "closed" is what an auto would take now
    const idle = m && !again ? (m.j.day - day) * DAY + m.j.dep - t - lead(m.a) : 0;
    if (idle > 2700) {
      const go = t + idle,
        r = trip(from, to, day + Math.floor(go / DAY), go % DAY, 1);
      if (r?.ways) return { ...r, closed: direct };
    }
    // starting or ending at a station that is also the best one for the other end: no train is needed at all. By road only when no other station is clearly closer to that end
    const s0 = from.s || to.s,
      side = from.s ? T.Z : T.A,
      rest =
        s0 && !(from.s && to.s)
          ? side
              .filter((q) => q.s == s0 && byRoad(q) <= gap(from.s ? to : from) * 1.3 + 0.9)
              .map((q) => timed(q, day, t))
              .filter(Boolean)
              .sort((p, q) => p.min + p.extra - q.min - q.extra)[0]
          : null;
    if (rest && (!m || rest.min + rest.extra <= m.cost)) return { alone: rest, end: from.s ? 1 : 0, direct, tried };
    if (!m) return null;
    direct.better = direct.auto + 5 + 0.3 * direct.fare < m.cost;
    if (direct.walk <= 25 && direct.walk + tired(direct.walk) <= m.cost) return { onfoot: direct, direct, tried };
    // both ends so far from the metro that getting to the nearest stations is as long as going straight there
    if (gap(from) + gap(to) > km * 0.85) return { none: direct, direct, tried };
    // other good ways, each of them better at something: time, money, walking or changes
    const main = about(m, day, t),
      ways = [main],
      road = (q) => q.mode == 'bus' || q.mode == 'auto',
      add = (only) => {
        const w = solve(T, { ...only, max: Math.max(need, Math.min(km * 0.35, 7)) });
        if (!w) return;
        const o = about(w, day, t);
        if (ways.some((x) => x.sign == o.sign) || o.time > main.time * 1.7 + 12) return;
        if (ways.every((x) => o.time < x.time - 2.5 || o.fare < x.fare - 14 || o.walk < x.walk - 4 || o.changes < x.changes))
          ways.push(o);
      };
    const no = (m0) => ({ a: (q) => q.mode != m0, z: (q) => q.mode != m0 }),
      bus = { a: (q) => q.mode == main.a.mode, z: (q) => q.mode == 'bus' };
    if (main.a.mode == 'auto' || main.b.mode == 'auto') add(no('auto'));
    if (main.a.mode == 'bus' || main.b.mode == 'bus') add(no('bus'));
    if (road(main.a) || road(main.b)) add({ a: (q) => !road(q), z: (q) => !road(q) });
    if (main.changes) add({ most: main.changes });
    if (main.walk > 9 && !road(main.b) && to.x !== undefined) add({ z: road });
    if (main.b.mode == 'auto') add(bus);
    if (main.b.mode == 'bus' || (main.b.mode == 'walk' && main.b.w > 9))
      add({ a: (q) => q.mode == main.a.mode, z: (q) => q.mode == 'auto' });
    return {
      ways: [
        main,
        ...ways
          .slice(1)
          .sort((p, q) => p.cost - q.cost)
          .slice(0, 3),
      ],
      direct,
      tried,
    };
  }
  // the next departures for one of these ways. The road part is worked out again for each, since traffic and buses change with the hour
  const departures = (w, day, t, n = 6) => {
    const l = plan(w.a.s.i, w.b.s.i, day, t + lead(w.a), n, w.most || 4);
    for (const j of l) j.end = timed(w.b, j.day, j.arr + inside(w.b) * 60) || { ...w.b, none: 1 };
    return l;
  };

  /* To be there by a time: for every good way, the last departures that still make it, earliest first. The last one is the one to take.
     First a trip at about the right time shows how long it takes; then the same is asked again for that time of day, since buses and traffic change */
  const abs = (j) => j.day * DAY + j.arr + lead(j.end);
  const norm = (T) => [Math.floor(T / DAY), T - Math.floor(T / DAY) * DAY];
  const leaving = (w, j) => j.day * DAY + j.dep - lead(w.a);
  function departuresBy(w, day, t, n = 6, from = -Infinity) {
    const T = day * DAY + t,
      span = (w.time || 60) * 60;
    for (const back of [4500, 14400]) {
      const l = departures(w, ...norm(T - span - back), 90).filter(
        (j) => !j.end.none && abs(j) <= T && T - abs(j) < 4 * 3600 && leaving(w, j) >= from,
      );
      if (l.length) return l.slice(-n);
    }
    return [];
  }
  /* now: this moment in seconds, if it matters. When the time to be there is still ahead, a train that has left is of no use */
  function tripBy(from, to, day, t, now = Infinity) {
    const T = day * DAY + t,
      ahead = now < T;
    let guess = 3600,
      r = null;
    for (let k = 0; k < 3; k++) {
      const q = trip(from, to, ...norm(T - guess));
      if (!q) return null;
      if (!q.ways) return { ...q, by: 1 };
      r = q;
      const next = q.ways[0].time * 60 + 240;
      if (q.closed || Math.abs(next - guess) < 420) break;
      guess = Math.min(next, 4 * 3600);
    }
    const inTime = (q) =>
        q.ways
          .map((w) => ({ ...w, deps: departuresBy(w, day, t, 6, ahead ? now - 60 : undefined) }))
          .filter((w) => w.deps.length),
      last = (l) => Math.max(...l.map((w) => leaving(w, w.deps.at(-1))));
    let ways = inTime(r);
    // is there a way that lets you leave clearly later? Mostly near the last trains of the night. One moment with a long wait does not mean there is none after it
    for (let k = 0, miss = 0, step = 480; k < 6 && miss < 3 && ways.length; k++) {
      const later = last(ways) + step,
        q = later < T && trip(from, to, ...norm(later));
      if (!q || !q.ways || q.closed) break;
      const l = q.ways.some((w) => later + w.time * 60 <= T) ? inTime(q) : [];
      if (l.length && last(l) > last(ways)) {
        r = q;
        ways = l;
        miss = 0;
        step = 480;
      } else {
        miss++;
        step += 360;
      }
    }
    if (ways.length) return { ...r, closed: undefined, ways, by: 1 };
    const q = ahead ? trip(from, to, ...norm(now)) : r; // the first ones from now on
    return q && { ...q, ...(q.ways ? { late: 1 } : {}), by: 1 };
  }

  // the closest stations to a place, for lists: how far, and how long on foot
  const reach = (x, z, i) =>
    nearest(x, z, 4).map((c) => {
      const q = walkTo(c.s, x, z, i);
      return { s: c.s, m: c.m, far: c.m > WALKABLE, walk: q.w, cost: c.m > WALKABLE ? c.m : q.w * 75 };
    });
  /* the last way from a to b on a day, or null */
  function last(a, b, day) {
    const svc = service(day);
    for (let t = 25.5 * 3600; t > 12 * 3600; t -= 900) {
      let j = one(a, b, svc, t);
      if (j) {
        for (let k; (k = one(a, b, svc, j.dep + 1));) j = k;
        return j;
      }
    }
    return null;
  }

  /* departures from a station, soonest first */
  function board(i, day, t, n = 8) {
    const out = [],
      ends = {};
    for (const [d, off] of [
      [day - 1, DAY],
      [day, 0],
    ])
      for (const tr of tripsOf(service(d))) {
        const k = tr.p.at.get(i);
        if (k === undefined || k == tr.p.s.length - 1) continue;
        const dep = tr.t0 + tr.p.d[k] - off,
          g = tr.line + tr.dir;
        if (!off) {
          const e = ends[g] || (ends[g] = { line: tr.line, dir: tr.dir, first: dep, last: dep });
          e.first = Math.min(e.first, dep);
          e.last = Math.max(e.last, dep);
        }
        if (dep >= t) out.push({ line: tr.line, dir: tr.dir, dep, pf: tr.p.pf[k], towards: S[tr.p.s.at(-1)], trip: tr });
      }
    out.sort((p, q) => p.dep - q.dep);
    return { next: out.slice(0, n), all: out, ends: Object.values(ends) };
  }

  /* trains on the move at a moment. span: from when to when a trip counts, if that is not from its start to its end */
  const running = (day, t, span = (tr) => [tr.t0, tr.t1]) => {
    const out = [];
    for (const [d, off] of [
      [day, 0],
      [day - 1, DAY],
    ])
      for (const tr of tripsOf(service(d))) {
        const [a, b] = span(tr);
        if (a <= t + off && t + off <= b) out.push({ tr, off });
      }
    return out;
  };

  /* ---------- search ---------- */
  const fold = (s) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\p{Script=Devanagari}\p{Script=Kannada}]+/gu, ' ')
      .trim();
  const tight = (s) => fold(s).replace(/ /g, '');
  const walkMin = (m) => Math.max(1, Math.round((m * 1.3) / 75)); // streets are about 1.3 times the straight line
  const nearest = (x, z, n = 1) =>
    S.map((s) => ({ s, m: Math.hypot(s.x - x, s.z - z) }))
      .sort((a, b) => a.m - b.m)
      .slice(0, n);
  let say = null, // the names as the app shows them, when that is not English
    pidx = null;
  const keysOf = (l) => [...new Set(l.filter(Boolean))].map((k) => [fold(k), tight(k)]);
  const stationIndex = () =>
    S.map((s) => ({
      kind: 'station',
      s,
      name: s.name,
      keys: keysOf([s.name, s.full, s.kn, ...s.alias.split('|'), say?.station(s)]),
    }));
  let idx = stationIndex();
  const places = () =>
    pidx ||
    (pidx = N.places.map((p, i) => ({
      kind: 'place',
      i,
      name: p[0],
      type: p[1],
      x: p[2],
      z: p[3],
      note: p[4],
      keys: keysOf([p[0], ...(p[5] || '').split('|'), p.kn, p.hi, say?.place(p[0])]),
    })));
  // names of areas in other scripts, [[name, Kannada, Hindi, x, z]...]: found by typing them too
  const other = new Map(),
    addNames = (list) => {
      for (const [n, kn, hi, x, z] of list)
        if (kn || hi) {
          const k = tight(n);
          (other.get(k) || other.set(k, []).get(k)).push([x, z, kn, hi]);
        }
      for (const p of N.places) {
        const o = p[1] == 'Area' && other.get(tight(p[0]))?.find((q) => Math.hypot(q[0] - p[2], q[1] - p[3]) < 2500);
        if (o) [, , p.kn, p.hi] = o;
      }
      pidx = null;
    },
    // {station: (s) => name, place: (name) => name}: people can type what they see
    setWords = (o) => {
      say = o;
      idx = stationIndex();
      pidx = null;
    };
  const score = (keys, q, qt) => {
    let b = 0;
    keys.forEach(([w, t], i) => {
      const v =
        w == q || t == qt
          ? 100
          : t.startsWith(qt)
            ? 82
            : (' ' + w).includes(' ' + q)
              ? 66
              : qt.length > 2 && t.includes(qt)
                ? 44
                : 0;
      b = Math.max(b, v - (i ? 3 : 0));
    });
    return b;
  };
  // one wrong, missing, extra or swapped letter is forgiven once there are four letters to go on
  const near1 = (a, b) => {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && a[i] == b[i]) i++;
    if (i == a.length && i == b.length) return true;
    return (
      a.slice(i + 1) == b.slice(i + 1) ||
      a.slice(i) == b.slice(i + 1) ||
      a.slice(i + 1) == b.slice(i) ||
      (a[i] == b[i + 1] && a[i + 1] == b[i] && a.slice(i + 2) == b.slice(i + 2))
    );
  };
  function search(text, n = 7) {
    const q = fold(text),
      qt = tight(text);
    if (!qt) return [];
    const run = (list, bonus) =>
      list
        .map((e) => ({ e, v: score(e.keys, q, qt) }))
        .filter((r) => r.v)
        .map((r) => ({ ...r, v: r.v + bonus - r.e.name.length * 0.05 }));
    let r = [
      ...run(idx, 9),
      ...run(places(), 0).map((o) => ({
        ...o,
        v: o.v - nearest(o.e.x, o.e.z)[0].m / 900 + (o.e.type != 'Area' && o.e.keys[0][1] == qt ? 9 : 0),
      })),
    ]; // a place typed in full comes before a station that is only near it
    if (!r.some((o) => o.v > 60) && qt.length > 3)
      for (const list of [idx, places()])
        for (const e of list)
          if (
            e.keys.some(
              ([w, t]) =>
                near1(t.slice(0, qt.length), qt) ||
                near1(t.slice(0, qt.length + 1), qt) ||
                w.split(' ').some((p) => near1(p.slice(0, qt.length), qt)),
            )
          )
            r.push({ e, v: (e.kind == 'station' ? 35 : 25) - e.name.length * 0.05 });
    r.sort((a, b) => b.v - a.v);
    // "Koramangala" before "Koramangala 2nd Block"
    const l = r.map((o) => o.e),
      seen = new Set();
    for (let i = 0; i < Math.min(l.length, n + 4); i++) {
      const j = l.findIndex((e, k) => k > i && e.kind == l[i].kind && l[i].keys[0][0].startsWith(e.keys[0][0] + ' '));
      if (j > 0) l.splice(i, 0, ...l.splice(j, 1));
    }
    return l
      .filter((e) => {
        const k = e.kind + tight(e.name);
        return !seen.has(k) && seen.add(k);
      })
      .slice(0, n)
      .map((e) => {
        if (e.kind == 'station') return { kind: e.kind, name: e.name, s: e.s };
        const c = reach(e.x, e.z, e.i).sort((a, b) => a.cost - b.cost)[0];
        return {
          kind: e.kind,
          i: e.i,
          name: e.name,
          type: e.type,
          note: e.note,
          x: e.x,
          z: e.z,
          s: c.s,
          m: c.m,
          far: c.far,
          walk: c.walk,
        };
      });
  }
  const clock = (t) => {
    t = Math.floor(t / 60) % 1440;
    if (t < 0) t += 1440;
    const h = Math.floor(t / 60);
    return `${h % 12 || 12}:${pad(t % 60)} ${h < 12 ? 'am' : 'pm'}`;
  };
  /* what a station board shows: one entry per direction, named after the farthest place its trains go, with the trains that stop short of it listed apart */
  function directions(i, day, t) {
    const g = {};
    for (const d of board(i, day, t, 1e4).all) {
      const o = (g[d.line + d.dir] = g[d.line + d.dir] || { line: d.line, dir: d.dir, to: {} });
      (o.to[d.towards.i] = o.to[d.towards.i] || []).push(d);
    }
    return Object.values(g)
      .map((o) => {
        const st = N.lines[o.line].st,
          me = st.indexOf(i),
          l = Object.values(o.to)
            .map((l) => ({
              to: l[0].towards,
              pf: l[0].pf,
              deps: l.map((d) => d.dep),
              last: l[l.length - 1].dep,
              far: Math.abs(st.indexOf(l[0].towards.i) - me),
            }))
            .sort((a, b) => b.far - a.far);
        return { line: o.line, dir: o.dir, ...l[0], short: l.slice(1).sort((a, b) => a.deps[0] - b.deps[0]) };
      })
      .sort((a, b) => a.deps[0] - b.deps[0]);
  }

  // named places that are best reached from an exit, the ones people are likely to know first
  const KNOWN = {
    Mall: 0,
    Market: 0,
    Sight: 0,
    'Railway station': 0,
    'Bus station': 0,
    Stadium: 0,
    Museum: 100,
    Park: 150,
    Temple: 100,
    College: 200,
    Hospital: 250,
    Area: 250,
    Office: 200,
  };
  let near = null;
  const around = (k, n = 2) => {
    if (!near) {
      near = {};
      W.forEach((l, i) =>
        l.forEach((w) => {
          if (w.k >= 0 && w.m < 800)
            (near[w.k] = near[w.k] || []).push({ name: N.places[i][0], m: w.m, v: w.m + (KNOWN[N.places[i][1]] ?? 300) });
        }),
      );
      for (const j in near) near[j].sort((a, b) => a.v - b.v);
    }
    return (near[k] || []).slice(0, n);
  };

  return {
    soon,
    exits: (i) => EX[i],
    ways,
    exit,
    way,
    path,
    trace,
    around,
    lead,
    INSIDE,
    S,
    L,
    byId,
    now,
    date,
    service,
    plan,
    reach,
    last,
    board,
    directions,
    running,
    search,
    nearest,
    walkMin,
    fare,
    cardFare,
    change,
    trip,
    departures,
    departuresBy,
    tripBy,
    addNames,
    setWords,
    timed,
    waysOf,
    solve,
    quick,
    least,
    inside,
    byRoad,
    gap,
    speed,
    onRoad,
    autoFare,
    LINK,
    RIDES,
    stopAt,
    awayAt,
    clock,
    chains,
    tripsOf,
  };
}

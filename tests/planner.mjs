// Checks the trip planner against slower methods that are hard to get wrong. Run: node tests/planner.mjs GTFS_FOLDER [part]
// part: metro (trains, fares, first and last trains, boards, names), doors (best way from door to door), sense (no silly answers), by (arrive by a time), or nothing for all
// GTFS_FOLDER: the unzipped feed from https://github.com/Vonter/bmrcl-gtfs. SEED=5 in front: other trips. Ends with an error when something is wrong
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { makePlanner } from '../src/core/planner.js';
const HERE = path.dirname(fileURLToPath(import.meta.url)),
  DATA = path.join(HERE, '../public/data/'),
  G = process.argv[2],
  PART = process.argv[3] || '';
if (!G) {
  console.log('Say where the timetable feed is: node tests/planner.mjs GTFS_FOLDER [metro|doors|sense|by]');
  process.exit(1);
}
const json = (f) => JSON.parse(fs.readFileSync(DATA + f, 'utf8')),
  bytes = (f) => new Uint8Array(fs.readFileSync(DATA + f));
const N = json('net.json'),
  B = json('buses.json'),
  P = makePlanner(N, B, { walks: bytes('walks.bin'), busways: bytes('busways.bin') }),
  csv = (f) => {
    const [h, ...r] = fs
      .readFileSync(path.join(G, f + '.txt'), 'utf8')
      .replace(/^\uFEFF/, '')
      .trim()
      .split(/\r?\n/)
      .map((l) => {
        const o = [];
        let q = 0,
          s = '';
        for (const c of l) {
          if (c == '"') q ^= 1;
          else if (c == ',' && !q) {
            o.push(s);
            s = '';
          } else s += c;
        }
        o.push(s);
        return o;
      });
    return r.map((x) => Object.fromEntries(h.map((k, i) => [k, x[i]])));
  };
let seed = +process.env.SEED || 7,
  wrong = 0;
const rnd = (n) => (seed = (seed * 16807) % 2147483647) % n;
const days = { weekday: 20809, monday: 20808, sunday: 20807, holiday: null };
for (const k of Object.keys(N.exceptions))
  if (N.exceptions[k] == 'holiday' && !days.holiday)
    days.holiday = Date.UTC(+k.slice(0, 4), k.slice(4, 6) - 1, +k.slice(6)) / 864e5;
const PARTS = { metro, doors, sense, by },
  ONE = P.S.length;
if (PART && !PARTS[PART]) {
  console.log(`There is no part "${PART}". It is one of: ${Object.keys(PARTS).join(', ')}`);
  process.exit(1);
}
for (const k in PARTS) if (!PART || PART == k) PARTS[k]();
if (wrong) console.log(`${wrong} WRONG`);
process.exitCode = wrong ? 1 : 0;

function metro() {
  const stops = Object.fromEntries(csv('stops').map((s) => [s.stop_id, s.parent_station || s.stop_id])),
    pfs = Object.fromEntries(csv('stops').map((s) => [s.stop_id, s.platform_code])),
    trips = Object.fromEntries(csv('trips').map((t) => [t.trip_id, t])),
    sec = (t) => t.split(':').reduce((a, b) => a * 60 + +b, 0),
    by = {};
  for (const r of csv('stop_times'))
    (by[r.trip_id] = by[r.trip_id] || []).push([
      +r.stop_sequence,
      stops[r.stop_id],
      sec(r.arrival_time),
      sec(r.departure_time),
      pfs[r.stop_id],
    ]);
  // the timetable file leaves out some last trains. data/last_trains.json has BMRCL's own times: put them back here as well, in our own way
  const ENDS = JSON.parse(fs.readFileSync(path.join(HERE, '../tools/data/last_trains.json'), 'utf8')).ends,
    hhmm = (s) => sec(s + ':00');
  for (const [svc, line, a, b, , last, gap] of ENDS) {
    let z = null;
    for (const t in by) {
      const l = by[t].sort((p, q) => p[0] - q[0]);
      if (
        trips[t].service_id == svc &&
        trips[t].route_id == line &&
        l[0][1] == a &&
        l[l.length - 1][1] == b &&
        (!z || l[0][2] > by[z][0][2])
      )
        z = t;
    }
    const d = hhmm(last) - by[z][0][2];
    if (d <= 0) continue;
    const l = by[z].map(([n, s, p, q, f]) => [n, s, p + d, q + d, f]);
    if (d * 2 >= gap * 60) {
      by[z + 'last'] = l;
      trips[z + 'last'] = trips[z];
    } else by[z] = l;
  }
  const hops = {};
  for (const t in by) {
    const l = by[t].sort((a, b) => a[0] - b[0]),
      s = trips[t].service_id;
    for (let i = 1; i < l.length; i++)
      (hops[s] = hops[s] || []).push([l[i - 1][3], l[i][2], l[i - 1][1], l[i][1], t, l[i - 1][4], l[i][4]]);
  }
  for (const s in hops) hops[s].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  // knows nothing about lines: goes through every stop-to-stop hop in time order, and keeps the earliest arrival at each platform for every number of changes.
  // Returns the best "arrival + what the changes count for", and the earliest arrival whatever the changes
  const lines = {};
  for (const k in N.lines) for (const i of N.lines[k].st) lines[N.st[i][0]] = (lines[N.st[i][0]] || 0) + 1;
  const change = (s, p, q) => {
    const c = N.change[s];
    if (!c) return [180, 180];
    const x = c.share?.find((x) => x.includes(p) && x.includes(q));
    return x ? [x[2], 60] : [c.t, 180];
  };
  const scan = (svc, a, b, t0) => {
    const at = Array.from({ length: 4 }, () => ({})),
      on = Array.from({ length: 4 }, () => new Map());
    let best = Infinity; // on: trip -> least penalty so far, at: station + platform -> [[arrival, penalty]]
    for (const [d, r, u, v, t, pu, pv] of hops[svc]) {
      if (d >= best) break;
      for (let n = 0; n < 4; n++) {
        let pen = on[n].get(t) ?? Infinity;
        if (!n && u == a && d >= t0) pen = 0;
        if (n && lines[u] > 1)
          for (const p in at[n - 1][u] || {}) {
            const [sec, add] = change(u, p, pu);
            for (const [x, y] of at[n - 1][u][p]) if (x + sec <= d) pen = Math.min(pen, y + add);
          }
        if (pen == Infinity) continue;
        on[n].set(t, pen);
        if (v == b) best = Math.min(best, r + pen);
        else if (lines[v] > 1) {
          const m = (at[n][v] = at[n][v] || {}),
            l = (m[pv] = m[pv] || []);
          if (!l.some(([x, y]) => x <= r && y <= pen)) l.push([r, pen]);
        }
      }
    }
    return best;
  };
  const T = Date.now();
  let n = 0,
    bad = 0,
    none = 0,
    changes = [0, 0, 0, 0];
  for (const [svc, day] of Object.entries(days)) {
    if (P.service(day) != svc) {
      console.log('calendar mismatch', svc, day, P.service(day));
      bad++;
    }
    for (let k = 0; k < 700; k++) {
      const a = rnd(ONE),
        b = rnd(ONE),
        t = 14400 + rnd(72000);
      if (a == b) continue;
      n++;
      const j = P.plan(a, b, day, t, 1)[0],
        want = scan(svc, P.S[a].id, P.S[b].id, t),
        got = j && j.day == day ? j.cost : Infinity;
      if (got != want) {
        bad++;
        if (bad < 6) console.log('differs', svc, P.S[a].name, '>', P.S[b].name, P.clock(t), 'planner', got, 'scan', want);
      }
      if (want == Infinity) none++;
      else {
        changes[j.legs.length - 1]++;
        for (let i = 1; i < j.legs.length; i++) {
          const l = j.legs[i],
            p = j.legs[i - 1],
            c = change(l.from.id, p.off, l.pf);
          if (l.dep - p.arr < c[0] || l.chg.t != c[0] || p.to != l.from) {
            bad++;
            console.log('change too short');
          }
        }
      }
    }
  }
  // just after midnight the last trains of the evening are still running, and belong to the day before
  let mid = 0;
  for (const x of P.tripsOf('weekday'))
    for (let i = 0; i < x.p.s.length - 1; i++) {
      const t = x.t0 + x.p.d[i] - 86400 - 20;
      if (t < 0) continue;
      for (const to of new Set([i + 1, x.p.s.length - 1, i + 1 + rnd(x.p.s.length - 1 - i)])) {
        const a = x.p.s[i],
          b = x.p.s[to],
          day = days.weekday + 1,
          j = P.plan(a, b, day, t, 1)[0],
          want = scan('weekday', P.S[a].id, P.S[b].id, t + 86400),
          got = j && j.day == day - 1 ? j.cost : Infinity;
        n++;
        mid++;
        if (want == Infinity || got != want) {
          bad++;
          console.log('after midnight differs', P.S[a].name, '>', P.S[b].name, P.clock(t), got, want);
        }
      }
    }
  console.log(`${mid} trips on trains that still run after midnight`);
  let fl = 0;
  for (const [svc, line, a, b, first, last] of ENDS) {
    const l = P.tripsOf(svc)
      .filter((x) => x.line == line && P.S[x.p.s[0]].id == a && P.S[x.p.s[x.p.s.length - 1]].id == b)
      .map((x) => x.t0 + x.p.a[0])
      .sort((x, y) => x - y);
    if (Math.abs(l[0] - hhmm(first)) > 59 || Math.abs(l[l.length - 1] - hhmm(last)) > 59) {
      fl++;
      console.log('first or last train differs from BMRCL', svc, line, a, P.clock(l[0]), P.clock(l[l.length - 1]));
    }
  }
  console.log(`first and last trains at ${ENDS.length} ends of lines against BMRCL's own timetable: ${fl} wrong`);
  console.log(
    `${n} trips checked on ${Object.keys(days).length} kinds of day in ${Date.now() - T} ms: ${bad} wrong, ${none} with no train left that day, changes 0/1/2/3: ${changes.join('/')}`,
  );
  const fr = Object.fromEntries(csv('fare_attributes').map((f) => [f.fare_id, +f.price]));
  let fb = 0,
    fn = 0;
  for (const r of csv('fare_rules')) {
    fn++;
    const a = P.byId[stops[r.origin_id] || r.origin_id],
      b = P.byId[stops[r.destination_id] || r.destination_id];
    if (P.fare(a.i, b.i) != fr[r.fare_id]) fb++;
  }
  console.log(`${fn} fares checked: ${fb} wrong`);
  let lb = 0;
  for (let k = 0; k < 150; k++) {
    const a = rnd(ONE),
      b = rnd(ONE);
    if (a == b) continue;
    const l = P.last(a, b, days.weekday);
    if (
      !l ||
      scan('weekday', P.S[a].id, P.S[b].id, l.dep) == Infinity ||
      scan('weekday', P.S[a].id, P.S[b].id, l.dep + 1) != Infinity
    )
      lb++;
  }
  console.log(`last trains checked: ${lb} wrong`);
  // station boards: every time shown must belong to a train that really leaves then and really ends where the board says
  const raw = {};
  for (const t in by) {
    const l = by[t],
      end = l[l.length - 1][1],
      s = trips[t].service_id;
    for (let i = 0; i < l.length - 1; i++) {
      const k = s + l[i][1] + end;
      (raw[k] = raw[k] || []).push(l[i][3]);
    }
  }
  for (const k in raw) raw[k].sort((a, b) => a - b);
  let bb = 0,
    bn = 0,
    all = 0;
  for (const [svc, day] of Object.entries(days))
    for (const s of P.S)
      for (const t of [18000, 32400, 63000, 79200]) {
        let shown = 0;
        for (const d of P.directions(s.i, day, t))
          for (const r of [d, ...d.short]) {
            bn++;
            shown += r.deps.length;
            const w = (raw[svc + s.id + r.to.id] || []).filter((x) => x >= t);
            if (w.join() != r.deps.join() || r.last != w[w.length - 1]) {
              bb++;
              if (bb < 4)
                console.log(
                  'board differs',
                  svc,
                  s.name,
                  '>',
                  r.to.name,
                  P.clock(t),
                  r.deps.slice(0, 3).map(P.clock),
                  w.slice(0, 3).map(P.clock),
                );
            }
          }
        const total = Object.keys(raw)
          .filter((k) => k.startsWith(svc + s.id))
          .reduce((a, k) => a + (P.byId[k.slice((svc + s.id).length)] ? raw[k].filter((x) => x >= t).length : 0), 0);
        if (total != shown) {
          all++;
          if (all < 4) console.log('trains missing on board', svc, s.name, P.clock(t), shown, 'of', total);
        }
      }
  console.log(`${bn} board rows checked on ${P.S.length} stations: ${bb} wrong, ${all} boards with missing trains`);
  const want = {
    'mg road': 'MG Road',
    majestic: 'Majestic',
    indranagar: 'Indiranagar',
    whitefeild: 'Whitefield',
    'kr puram': 'KR Pura',
    elec: 'Electronic City',
    'silk board': 'Central Silk Board',
    biec: 'Madavara',
    ಮೆಜೆಸ್ಟಿಕ್: null,
    itpl: 'Pattandur Agrahara',
    yeshwanthpur: 'Yeshwantpur',
    jayanagr: 'Jayanagar',
    banashankri: 'Banashankari',
    iim: 'IIM Bilekahalli',
    nagasandra: 'Nagasandra',
    konankunte: 'Konanakunte Cross',
  };
  let lost = 0;
  for (const q in want) {
    const r = P.search(q);
    if (want[q] && r[0]?.name != want[q]) lost++;
    console.log(
      q.padEnd(14),
      '→',
      r
        .slice(0, 3)
        .map((x) => x.name + (x.kind == 'place' ? ` (${x.type}, ${x.walk} min to ${x.s.name})` : ''))
        .join(' | ') || 'nothing',
      want[q] && r[0]?.name != want[q] ? '   <<< expected ' + want[q] : '',
    );
  }
  wrong += bad + fl + fb + lb + bb + all + lost;
}

/* the best way from door to door. The planner stops looking as soon as nothing better is possible; here every station at both ends is tried with every way of getting there */
function doors() {
  const T0 = Date.now(),
    n = +process.env.N || 24;
  let bad = 0,
    sum = 0,
    tried = 0,
    worst = 0,
    night = 0,
    modes = {};
  seed = +process.env.SEED || 11;
  const some = () => (rnd(5) ? { i: rnd(N.places.length) } : { s: P.S[rnd(ONE)] }),
    spot = (o) => (o.s ? o : { x: N.places[o.i][2], z: N.places[o.i][3], i: o.i }),
    name = (o) => (o.s ? o.s.name : N.places[o.i][0]);
  const gapOf = (o) => (o.s ? 0 : Math.min(...P.S.map((s) => Math.hypot(s.x - o.x, s.z - o.z))) * 0.0013),
    wheels = (q) => (/bus|auto/.test(q.mode) ? q.m * 0.0013 : 0),
    apart = (a, b) => Math.hypot((a.s || a).x - (b.s || b).x, (a.s || a).z - (b.s || b).z) * 0.0013;
  let none = 0;
  // the lowest cost over everything, and how long you would stand and wait for that train
  const every = (a, b, day, t) => {
    let best = Infinity,
      idle = 0;
    const most = Math.max(1.25 * (gapOf(a) + gapOf(b)) + 2.5, apart(a, b) / 2) + 1e-6;
    const Z = P.S.map(() => []);
    for (const q of P.waysOf(b, 1)) Z[q.s.i].push(q);
    for (const q0 of P.waysOf(a, 0)) {
      const q = P.timed(q0, day, t);
      if (!q) continue;
      const go = t + (q.min + P.inside(q)) * 60;
      for (let j = 0; j < ONE; j++) {
        if (!Z[j].length || j == q.s.i) continue;
        const m = P.plan(q.s.i, j, day, go, 1)[0];
        if (!m) continue;
        for (const y of Z[j]) {
          if (wheels(q) + wheels(y) > most) continue;
          const e = P.timed(y, m.day, m.arr + P.inside(y) * 60);
          if (!e) continue;
          const c = ((m.day - day) * 86400 + m.cost - t) / 60 + q.extra + P.inside(e) + e.min + e.extra;
          const w = (m.day - day) * 86400 + m.dep - go;
          if (c < best - 1e-6 || (c < best + 1e-6 && w > idle)) {
            best = c;
            idle = w;
          }
        }
      }
    }
    return { best, idle };
  };
  for (let k = 0; k < n; k++) {
    const f = some(),
      g = some(),
      a = spot(f),
      b = spot(g),
      day = Object.values(days)[rnd(4)],
      t = k % 8 ? 17000 + rnd(68000) : rnd(86400);
    if (a.s && a.s == b.s) continue;
    const c0 = performance.now(),
      r = P.trip(a, b, day, t);
    worst = Math.max(worst, performance.now() - c0);
    let { best, idle } = every(a, b, day, t);
    // at night the trip is planned for the first train of the morning
    if (r?.closed) {
      night++;
      if (!(idle > 2700)) {
        bad++;
        console.log('called closed while trains run', name(f), '>', name(g), P.clock(t));
      }
      const go = t + idle;
      best = every(a, b, day + Math.floor(go / 86400), go % 86400).best;
    } else if (idle > 2700 && r?.ways) {
      bad++;
      console.log('no word about the long wait', name(f), '>', name(g), P.clock(t));
    }
    const got = r?.ways ? r.ways[0].cost : null,
      less = r?.alone ? r.alone.min + r.alone.extra : r?.onfoot ? r.onfoot.walk : null;
    sum++;
    if (r?.ways) {
      tried += r.tried;
      const m = r.ways[0].a.mode + ' > ' + r.ways[0].b.mode;
      modes[m] = (modes[m] || 0) + 1;
    }
    if (r?.none) {
      none++;
      if (gapOf(a) + gapOf(b) <= 0.85 * apart(a, b)) {
        bad++;
        console.log('says no metro, but there is', name(f), '>', name(g));
      }
      continue;
    }
    if (r?.alone && wheels(r.alone) > gapOf(r.end ? b : a) * 1.3 + 0.9) {
      bad++;
      console.log('no train, but a station is much closer', name(f), '>', name(g), P.clock(t));
    }
    if (got !== null ? Math.abs(got - best) > 1e-6 : less !== null ? less > best + 1e-6 && !r.onfoot : best < Infinity) {
      bad++;
      console.log('differs', name(f), '>', name(g), P.clock(t), 'planner', got ?? less, 'every way', best);
    }
  }
  console.log(
    `${sum} trips from door to door, every station and every way tried: ${bad} wrong, ${night} of them at night, ${none} with no metro near enough. The planner needed ${(tried / sum).toFixed(0)} pairs of stations on average, slowest ${worst.toFixed(0)} ms. ${JSON.stringify(modes)}. ${Date.now() - T0} ms`,
  );
  wrong += bad;
}

/* no silly answers: thousands of random trips at every hour. The metro does the travelling, a bus or an auto only the part to a station near the door */
function sense() {
  const T0 = Date.now(),
    secs = +process.env.SECS || 20,
    C = { trips: 0, 'no train': 0, 'no metro near': 0, night: 0 },
    bad = {};
  seed = +process.env.SEED || 3;
  let slow = 0;
  const flag = (k, s) => {
    (bad[k] = bad[k] || []).push(s);
  };
  const gapOf = (o) => (o.s ? 0 : Math.min(...P.S.map((s) => Math.hypot(s.x - o.x, s.z - o.z))) * 0.0013),
    wheels = (q) => (/bus|auto/.test(q.mode) ? q.m * 0.0013 : 0),
    place = () => {
      const i = rnd(N.places.length),
        p = N.places[i];
      return { x: p[2], z: p[3], i, name: p[0] };
    },
    station = () => {
      const s = P.S[rnd(ONE)];
      return { s, name: s.name };
    };
  while (Date.now() - T0 < secs * 1000) {
    const k = rnd(4),
      a = k & 1 ? station() : place(),
      b = k & 2 ? station() : place();
    if (a.s && a.s == b.s) continue;
    const day = Object.values(days)[rnd(4)],
      t = rnd(3) ? 300 * rnd(288) : 79200 + 60 * rnd(120),
      id = `${a.name} > ${b.name}, day ${day}, ${P.clock(t)}`,
      c0 = performance.now(),
      r = P.trip(a.s ? { s: a.s } : a, b.s ? { s: b.s } : b, day, t);
    slow = Math.max(slow, performance.now() - c0);
    C.trips++;
    if (!r) {
      flag('no answer', id);
      continue;
    }
    if (r.none) {
      C['no metro near']++;
      continue;
    }
    if (r.onfoot) {
      if (r.onfoot.walk > 25) flag('a long walk', id);
      continue;
    }
    const ga = gapOf(a),
      gb = gapOf(b),
      km = r.direct.km;
    if (r.alone) {
      C['no train']++;
      if (wheels(r.alone) > (r.end ? gb : ga) * 1.3 + 0.9) flag('no train, but a station is much closer', id);
      continue;
    }
    if (r.closed) C.night++;
    r.ways.forEach((w, i) => {
      const road = wheels(w.a) + wheels(w.b),
        need = 1.25 * (ga + gb) + 2.5;
      if (road > Math.max(need, i ? Math.min(km * 0.35, 7) : km / 2) + 1e-6)
        flag(i ? 'another way with a long ride by road' : 'the best way has a long ride by road', id);
    });
    const w = r.ways[0],
      idle = (w.j.day - day) * 86400 + w.j.dep - t - P.lead(w.a);
    if (!r.closed && idle > 2700) flag('a long wait and no word about it', id);
    if (r.closed && idle <= 2700) flag('called closed, but a train comes soon', id);
  }
  const n = Object.values(bad).reduce((s, l) => s + l.length, 0);
  for (const k in bad) console.log(k, bad[k].length, bad[k].slice(0, 3));
  console.log(
    `${C.trips} random trips at every hour: ${n} silly answers. ${C['no train']} need no train, ${C['no metro near']} have no metro near enough, ${C.night} wait for the first train. Slowest ${slow.toFixed(0)} ms`,
  );
  wrong += n;
}

// arrive by a time: everybody has to be there in time, the last train that makes it has to be offered, and leaving clearly later must not work
function by() {
  const D = 86400,
    abs = (j) => j.day * D + j.arr + P.lead(j.end),
    leave = (w, j) => j.day * D + j.dep - P.lead(w.a),
    T0 = Date.now(),
    secs = +(process.env.SECS || 25),
    bad = {},
    flag = (k, s) => (bad[k] = bad[k] || []).push(s);
  let n = 0,
    early = 0,
    slow = 0,
    none = 0;
  const place = () => {
      const i = rnd(N.places.length),
        p = N.places[i];
      return { name: p[0], x: p[2], z: p[3], i };
    },
    station = () => {
      const s = P.S[rnd(P.S.length)];
      return { name: s.name, s };
    },
    end = (o) => (o.s ? { s: o.s } : o);
  while (Date.now() - T0 < secs * 1000) {
    const a = rnd(2) ? station() : place(),
      b = rnd(2) ? station() : place();
    if (a.s && a.s == b.s) continue;
    const day = Object.values(days)[rnd(4)],
      t = 300 * rnd(288),
      T = day * D + t,
      id = `${a.name} > ${b.name}, day ${day}, by ${P.clock(t)}`,
      c0 = performance.now(),
      r = P.tripBy(end(a), end(b), day, t);
    slow = Math.max(slow, performance.now() - c0);
    if (!r?.ways) continue;
    n++;
    if (r.late) {
      none++;
      const h = t / 3600;
      if (h > 9.5 && h < 22) flag('nothing in time in the middle of the day', id);
      continue;
    }
    let best = 0;
    for (const w of r.ways) {
      const l = w.deps,
        z = l.at(-1);
      if (l.some((j) => abs(j) > T)) flag('late', id);
      if (l.some((j, i) => i && j.dep + j.day * D < l[i - 1].dep + l[i - 1].day * D)) flag('not in order', id);
      best = Math.max(best, leave(w, z));
      const s = leave(w, z) + 61,
        nx = P.departures(w, Math.floor(s / D), s % D, 1)[0];
      if (nx && !nx.end.none && abs(nx) <= T) flag('a later train of the same way would do', id + ' ' + P.clock(nx.dep));
    }
    for (let s = best + 480; s < T; s += 240) {
      const q = P.trip(end(a), end(b), Math.floor(s / D), s % D),
        w = q?.ways?.[0];
      // the real moment of arrival: when the metro has closed it is tomorrow
      if (w && w.j.day * D + w.j.arr + P.lead(w.b) <= T) {
        early++;
        if (s - best > 900 && t > 5 * 3600)
          /* after midnight, among the very last trains, a way a little better may be missed */ flag(
            'more than 15 minutes later is possible',
            id + ', leave ' + P.clock(best % D) + ' or ' + P.clock(s % D),
          );
        break;
      }
    }
  }
  const m = Object.values(bad).reduce((s, l) => s + l.length, 0);
  for (const k in bad) console.log(k, bad[k].length, bad[k].slice(0, 3));
  console.log(
    `${n} trips to be there by a time: ${m} wrong, ${none} with nothing in time, ${early} could leave a little later another way. Slowest ${slow.toFixed(0)} ms`,
  );
  wrong += m;
}

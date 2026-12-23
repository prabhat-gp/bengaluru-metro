"""Direct buses between places and metro stations -> buses.js (the last part of a trip, when it is too far to walk).

  python build_buses.py WORK OUT        (after build_net.py, before build_walks.py)

WORK: bmtc/*.txt, the city bus timetable (see README.md). The slow part is kept in WORK/buses.npz: delete it after downloading a new one.
The bus timetable assumes the same speed all day, so only its roads, routes, fares and numbers of buses are used. planner.js works out the minutes.
Also writes busways.js: the road each of these buses takes, to draw it on the map.
"""
import base64, collections, json, math, os, re, sys, time
import numpy as np, pyarrow as pa, pyarrow.csv as pc, pyarrow.compute as pq, shapely

WORK, OUT = sys.argv[1], sys.argv[2]; t0 = time.time()
def say(*a): print(f'{time.time() - t0:5.1f}s', *a, flush=True)
DAY0, DAY1, EVE1 = 7 * 3600, 21 * 3600, 23 * 3600          # "daytime" and "evening" for how often a bus comes
STOP, WALK = 480, 1200                                      # metres on foot between a station exit and its bus stop, and between the other stop and the place
PER_KM, AUTO_KM = 60 / 12, 60 / 16.6                        # minutes per km of road by day, only used here to choose between buses
# kinds of route anybody can take; the rest are school, factory and depot runs
OPEN = re.compile(r'^(O EXP V-|O EXP-|EXP NICE-|EXP-|VV-|VW-|V-|MF-|KBS-|SBS-|MKT-|KIA-|G-|K-|BC-|NICE-|CHAKRA-|TR-|HSR FDR-|BTP-|SPL |SAMPARKA-|KANAKAPURA-)?(EXP )?[A-Z]*-?\d')

src = open(f'{OUT}/net.js', encoding='utf-8').read(); N = json.loads(src[src.index('{'):])
ST = np.array([[s[4], s[5]] for s in N['st']], float); PL = np.array([p[2:4] for p in N['places']], float); ns = len(ST)
door = [[e[2:4] for e in N['ent'] if e[0] == i] or [ST[i].tolist()] for i in range(ns)]


def read():
    """one line per call of a public bus on an ordinary Tuesday, in the order of the trips"""
    D = f'{WORK}/bmtc/'; get = lambda f, cols, **k: pc.read_csv(D + f + '.txt', convert_options=pc.ConvertOptions(include_columns=cols, **k)); dic = pa.dictionary(pa.int32(), pa.string())
    cal = get('calendar', ['service_id', 'tuesday']).to_pydict(); runs = {s for s, t in zip(cal['service_id'], cal['tuesday']) if t}; rt = get('routes', ['route_id', 'route_short_name']).to_pydict(); short = dict(zip(rt['route_id'], rt['route_short_name']))
    tr = get('trips', ['trip_id', 'route_id', 'service_id']).to_pydict(); route = {t: short[r] for t, r, s in zip(tr['trip_id'], tr['route_id'], tr['service_id']) if s in runs and OPEN.match(short[r])}
    T = get('stop_times', ['trip_id', 'arrival_time', 'stop_id', 'stop_sequence', 'shape_dist_traveled'], column_types={'trip_id': dic, 'stop_id': dic, 'arrival_time': pa.string()}).combine_chunks()
    col = lambda k: T[k].combine_chunks() if isinstance(T[k], pa.ChunkedArray) else T[k]
    ti, si = col('trip_id'), col('stop_id'); names = [route.get(t) for t in ti.dictionary.to_pylist()]; number = lambda r: re.sub(r'^O ', '', r.strip()).split(' ')[0] if not r.startswith(('O EXP V-', 'EXP NICE-', 'HSR FDR-', 'SPL ')) else ' '.join(r.split(' ')[:3 if r.startswith('O EXP V-') else 2]).replace('O EXP', 'EXP')
    label = sorted({number(r) for r in names if r}); at = {r: i for i, r in enumerate(label)}; rid = np.array([at[number(r)] if r else -1 for r in names]); trip = ti.indices.to_numpy(); keep = rid[trip] >= 0
    h = np.char.zfill(np.array(T['arrival_time'].to_pylist(), dtype='U8'), 8).view('U1').reshape(-1, 8); n = np.where(h == ':', '0', h).astype(np.int32); sec = n @ np.array([36000, 3600, 0, 600, 60, 0, 10, 1])
    o = np.lexsort((T['stop_sequence'].to_numpy(), trip)); o = o[keep[o]]; s = get('stops', ['stop_id', 'stop_name', 'stop_lat', 'stop_lon']).to_pydict(); pos = {k: (n, (lo - 77.5929) * 108480, -(la - 12.9757) * 110640) for k, n, la, lo in zip(s['stop_id'], s['stop_name'], s['stop_lat'], s['stop_lon'])}; where = [pos[k] for k in si.dictionary.to_pylist()]
    rt_of = dict(zip(tr['trip_id'], tr['route_id'])); ids = ti.dictionary.to_pylist()
    return dict(tid=np.array(ids), trt=np.array([rt_of.get(t, '') for t in ids]), sid=np.array(si.dictionary.to_pylist()), trip=trip[o].astype(np.int32), stop=si.indices.to_numpy()[o].astype(np.int32), sec=sec[o].astype(np.int32), m=T['shape_dist_traveled'].to_numpy()[o].astype(np.float32), rid=rid.astype(np.int32), xy=np.array([w[1:] for w in where]), names=np.array([w[0] for w in where]), label=np.array(label))


saved = f'{WORK}/buses.npz'
if not os.path.exists(saved): np.savez(saved, **read())
B = np.load(saved); trip, stop, sec, m, rid, xy, names, label, tid, trt, sid_ = (B[k] for k in ('trip', 'stop', 'sec', 'm', 'rid', 'xy', 'names', 'label', 'tid', 'trt', 'sid')); K = len(xy); say(len(trip), 'calls of', len(np.unique(trip)), 'buses,', K, 'stops,', len(label), 'route numbers')

# ---------- which stops are near which station, and near which place ----------
foot = np.stack([np.min([np.hypot(xy[:, 0] - x, xy[:, 1] - y) for x, y in d], 0) for d in door]) * 1.3   # station x stop, metres on foot
near_st = [np.nonzero(foot[:, k] <= STOP)[0] for k in range(K)]; isB = (foot <= STOP).any(0)
gap = np.stack([np.hypot(xy[:, 0] - x, xy[:, 1] - y) for x, y in PL]) * 1.3; near_pl = [np.nonzero(gap[i] <= WALK)[0] for i in range(len(PL))]; isA = (gap <= WALK).any(0)
first = np.nonzero(np.r_[True, trip[1:] != trip[:-1]])[0]; end = np.r_[first[1:], len(trip)]; which = np.repeat(np.arange(len(first)), end - first)
def pairs(to):
    """every (stop at a metro station, stop near a place) that one bus joins in the right order: road length, how often, first and last bus, routes"""
    v = np.nonzero(isB[stop])[0]; n = end[which[v]] - v - 1 if to else v - first[which[v]]; b = np.repeat(v, n); a = (b + 1 if to else np.repeat(first[which[v]], n)) + np.arange(n.sum()) - np.repeat(np.cumsum(n) - n, n)
    km = np.abs(m[a] - m[b]) / 1000; ok = isA[stop[a]] & (km < 45) & (km > .3); a, b, km = a[ok], b[ok], km[ok]; key = stop[b].astype(np.int64) * K + stop[a]; o = np.lexsort((km, trip[a], key)); same = np.r_[False, (key[o][1:] == key[o][:-1]) & (trip[a][o][1:] == trip[a][o][:-1])]; o = o[~same]   # a bus that comes past twice counts once
    key, km, r, dep, a, b = key[o], km[o], rid[trip[a[o]]], sec[b[o] if to else a[o]], a[o], b[o]; o = np.lexsort((km, r, key)); key, km, r, dep, a, b = (v[o] for v in (key, km, r, dep, a, b)); g = np.nonzero(np.r_[True, (key[1:] != key[:-1]) | (r[1:] != r[:-1])])[0]
    add = lambda x: np.add.reduceat(x, g); day, eve, cnt = add(((dep >= DAY0) & (dep < DAY1)).astype(int)), add(((dep >= DAY1) & (dep < EVE1)).astype(int)), np.diff(np.r_[g, len(key)]); G = dict(key=key[g], r=r[g], km=add(km) / cnt, day=day, eve=eve, lo=np.minimum.reduceat(dep, g), hi=np.maximum.reduceat(dep, g), ia=a[g], ib=b[g]); keep = day >= 5; G = {k: v[keep] for k, v in G.items()}
    # of the routes joining two stops, take the quick ones only: a slower route is worth boarding if it is there before a quicker one would be
    o = np.lexsort((G['km'], G['key'])); G = {k: v[o] for k, v in G.items()}; g = np.nonzero(np.r_[True, G['key'][1:] != G['key'][:-1]])[0]; size = np.diff(np.r_[g, len(o)]); base = np.repeat(g, size); cum = lambda x: np.cumsum(x) - np.r_[0, np.cumsum(x)][base]
    tot = cum(G['day']); mins = (504 + cum(G['day'] * G['km'] * PER_KM)) / tot; best = np.minimum.reduceat(mins, g); pick = np.arange(len(o)) - base; take = np.zeros(len(g), int); hit = np.nonzero(mins <= np.repeat(best, size) + 1e-9)[0]; take[::-1] = 0; who = np.repeat(np.arange(len(g)), size); take[who[hit][::-1]] = pick[hit][::-1]; use = pick <= take[who]
    G = {k: v[use] for k, v in G.items()}; who = who[use]; g = np.nonzero(np.r_[True, who[1:] != who[:-1]])[0]; add = lambda x: np.add.reduceat(x, g); n = add(G['day']); out = dict(b=G['key'][g] // K, a=G['key'][g] % K, km=add(G['day'] * G['km']) / n, n=n, eve=add(G['eve']), lo=np.minimum.reduceat(G['lo'], g), hi=np.maximum.reduceat(G['hi'], g)); rows = [i[np.argsort(-G['day'][i], kind='stable')] for i in np.split(np.arange(len(who)), g[1:])]     # the rows of G behind each pair, the most frequent route first
    return out, rows, G


# ---------- the quickest way to every station by metro alone, to drop buses that never help ----------
hop = np.full((ns, ns), np.inf); L = {k: l['st'] for k, l in N['lines'].items()}; state = [(k, s) for k in L for s in L[k]]; ix = {q: i for i, q in enumerate(state)}; T = np.full((len(state),) * 2, np.inf); np.fill_diagonal(T, 0)
for p in N['pat']:
    for i in range(len(p['s']) - 1): u, v = ix[p['l'], p['s'][i]], ix[p['l'], p['s'][i + 1]]; w = (p['a'][i + 1] - p['a'][i]) / 60; T[u, v] = min(T[u, v], w); T[v, u] = min(T[v, u], w)
for (k, s), i in ix.items():
    for (q, r), j in ix.items():
        if s == r and k != q: T[i, j] = 6
for k in range(len(state)): T = np.minimum(T, T[:, [k]] + T[[k], :])
of = np.array([s for _, s in state]); metro = np.stack([[T[np.ix_(of == a, of == b)].min() for b in range(ns)] for a in range(ns)]); say('metro alone: longest', round(metro.max()), 'min')

straight = np.hypot(PL[:, None, 0] - ST[None, :, 0], PL[:, None, 1] - ST[None, :, 1]); wk = straight * 1.3 / 75; wcost = np.where(straight < 2600, 1.3 * wk + .5 * np.maximum(0, wk - 12) + 1.2 * np.maximum(0, wk - 25), np.inf); akm = straight * 1.3 / 1000; acost = akm * AUTO_KM + 9 + .3 * (36 + 18 * np.maximum(0, akm - 2))
links = [[None, None] for _ in PL]; used = [{}, {}]; tables = []; kept = 0
for to in (1, 0):
    G, rows, R = pairs(to); tables.append((G, rows, R)); say('to places' if to else 'from places', len(rows), 'pairs of stops'); o = np.argsort(G['a'], kind='stable'); lo = np.searchsorted(G['a'][o], np.arange(K + 1)); wait = 504 / G['n']; ride = G['km'] * PER_KM; base = 4 + 1.3 * wait + 1.25 * ride
    for i, near in enumerate(near_pl):
        P = np.concatenate([o[lo[k]:lo[k + 1]] for k in near]) if len(near) else np.zeros(0, int); best = {}
        if not len(P): continue
        c = base[P] + 1.3 * gap[i][G['a'][P]] / 75
        for j in np.argsort(c, kind='stable')[:4000]:
            for s in near_st[G['b'][P[j]]]:
                v = c[j] + 1.3 * foot[s, G['b'][P[j]]] / 75
                if v < best.get(s, (1e9,))[0]: best[int(s)] = (v, int(P[j]))
        # kept: buses that beat walking and the buses from other stations. An auto is dearer, so it only rules out a bus that is much slower
        cost = wcost[i].copy(); auto = (acost[i] + metro).min(1)
        for s, (v, _) in best.items(): cost[s] = min(cost[s], v)
        good = sorted((v, s, p) for s, (v, p) in best.items() if v < (np.delete(cost, s) + np.delete(metro[s], s)).min() + 3 and v < wcost[i][s] + 2 and v < auto[s] + 25)[:6]; links[i][1 - to] = good
        for _, s, p in good: used[1 - to].setdefault((p, s), len(used[1 - to])); kept += 1
say(kept, 'links,', [len(u) for u in used], 'different ones;', sum(1 for l in links if l[0]), 'places with a bus from a station')

# ---------- buses.js ----------
sid, stops, aid, away, rno, nums = {}, [], {}, [], {}, []
def st_stop(s, k):
    if (s, k) not in sid: sid[s, k] = len(stops); stops.append([s, *map(round, xy[k]), str(names[k]).strip()])
    return sid[s, k]
def pl_stop(k):
    q = (str(names[k]).strip(), *(round(v / 40) for v in xy[k]))
    if q not in aid: aid[q] = len(away); away.append([q[0], round(xy[k][0]), round(xy[k][1])])
    return aid[q]
def number(r):
    if r not in rno: rno[r] = len(nums); nums.append(str(label[r]))
    return rno[r]
# what a ride costs, and the road it takes: from the bus timetable, for the few links that are kept
pick = [(d, p, s) for d in (0, 1) for p, s in used[d]]; get = lambda f, cols: pc.read_csv(f'{WORK}/bmtc/{f}.txt', convert_options=pc.ConvertOptions(include_columns=cols))
def ride(d, x):
    """one row of a table: route, stop where you get in, stop where you get out"""
    R = tables[d][2]; a, b = int(R['ia'][x]), int(R['ib'][x]); i, j = (a, b) if a < b else (b, a); return str(trt[trip[a]]), str(sid_[stop[i]]), str(sid_[stop[j]]), str(tid[trip[a]]).split(':')[0], float(m[i]), float(m[j])
rows = {(d, p): [ride(d, int(x)) for x in tables[d][1][p][:3]] for d, p, _ in pick}; price = dict(zip(*[c for c in get('fare_attributes', ['fare_id', 'price']).to_pydict().values()]))
F = get('fare_rules', ['fare_id', 'route_id', 'origin_id', 'destination_id']); F = F.filter(pq.and_(pq.is_in(F['route_id'], pa.array(sorted({r[0] for l in rows.values() for r in l}))), pq.is_in(F['origin_id'], pa.array(sorted({r[1] for l in rows.values() for r in l}))))); F = F.to_pydict(); fare = {(r, a, b): price[f] for f, r, a, b in zip(F['fare_id'], F['route_id'], F['origin_id'], F['destination_id'])}
cost = {k: [c for c in (fare.get(r[:3]) for r in l) if c is not None] for k, l in rows.items()}; say('fares found for', sum(1 for c in cost.values() if c), 'of', len(cost), 'links')
Z = get('shapes', ['shape_id', 'shape_pt_lat', 'shape_pt_lon', 'shape_pt_sequence', 'shape_dist_traveled']); Z = Z.filter(pq.is_in(Z['shape_id'], pa.array(sorted({l[0][3] for l in rows.values()})))); zi = Z['shape_id'].combine_chunks().dictionary_encode(); zi = zi.combine_chunks() if isinstance(zi, pa.ChunkedArray) else zi; zc = zi.indices.to_numpy(); zo = np.lexsort((Z['shape_pt_sequence'].to_numpy(), zc)); zc = zc[zo]
zx, zz, zm = ((Z['shape_pt_lon'].to_numpy()[zo] - 77.5929) * 108480, -(Z['shape_pt_lat'].to_numpy()[zo] - 12.9757) * 110640, Z['shape_dist_traveled'].to_numpy()[zo]); zat = {k: (np.searchsorted(zc, i), np.searchsorted(zc, i, 'right')) for i, k in enumerate(zi.dictionary.to_pylist())}
def road(l):
    """points of the road from one stop to the other, thinned to what can be seen on the map"""
    _, _, _, k, d0, d1 = l[0]; i, j = zat[k]; x, z, q = zx[i:j], zz[i:j], zm[i:j]; c = (q > d0 + 5) & (q < d1 - 5); at = lambda d: [np.interp(d, q, x), np.interp(d, q, z)]; return shapely.get_coordinates(shapely.simplify(shapely.linestrings(np.vstack((at(d0), np.column_stack((x[c], z[c])), at(d1)))), 14))

ch = lambda v: chr(35 + int(v)); two = lambda v: ch(int(v) // 92) + ch(int(v) % 92); hour = lambda t: ch(max(0, min(91, round((t - 14400) / 900)))); code, at = '', [{}, {}]
for d in (0, 1):
    G, _, R = tables[d]; routes = [R['r'][x] for x in tables[d][1]]
    for (p, s) in used[d]:
        at[d][p, s] = len(at[0]) + len(at[1]); r = routes[p][:3]; code += two(st_stop(s, int(G['b'][p]))) + two(pl_stop(int(G['a'][p]))) + two(min(8463, round(G['km'][p] * 20))) + ch(min(91, max(1, round(840 / G['n'][p])))) + ch(min(91, round(120 / G['eve'][p])) if G['eve'][p] else 0) + hour(G['lo'][p]) + hour(G['hi'][p]) + two(min(cost[d, p], default=0)) + two(max(cost[d, p], default=0)) + ch(len(r)) + ''.join(two(number(int(x))) for x in r)
plan = ''
for i, l in enumerate(links):
    for d in (0, 1):
        plan += ch(len(l[d] or []))
        for v, s, p in l[d] or []: plan += two(at[d][p, s]) + ch(min(91, math.ceil(gap[i][tables[d][0]['a'][p]] / 75)))
js = 'window.METRO_BUS=' + json.dumps(dict(num=nums, stop=stops, away=[a[0] for a in away], xy=[v for a in away for v in a[1:]], link=code, plan=plan), separators=(',', ':'), ensure_ascii=False); open(f'{OUT}/buses.js', 'w', encoding='utf-8').write(js); say('buses.js', len(js.encode()) // 1000, 'KB:', len(stops), 'stops at stations,', len(away), 'near places,', len(nums), 'route numbers')

# ---------- busways.js: in the order of the links, always from the station outwards. As in walks.js, a road repeats the start of an earlier one ----------
out = bytearray(); done = collections.defaultdict(list); total = 0
def num(v):
    while v > 127: out.append(v & 127 | 128); v >>= 7
    out.append(v)
zig = lambda v: v * 2 if v >= 0 else -v * 2 - 1
for d, p, s in pick:
    q = road(rows[d, p]); q = q if d == 0 else q[::-1]; q = [tuple(v) for v in np.round(q / 4).astype(int).tolist()]; q = [v for j, v in enumerate(q) if not j or v != q[j - 1]]; ref = same = 0
    for back, o in enumerate(reversed(done[s][-90:]), 1):
        n = 0
        while n < len(o) and n < len(q) and o[n] == q[n]: n += 1
        if n > same: ref, same = back, n
    done[s].append(q); num(ref); num(same) if ref else None; num(len(q) - same); last = q[same - 1] if same else (0, 0); total += len(q)
    for v in q[same:]: num(zig(v[0] - last[0])); num(zig(v[1] - last[1])); last = v
open(f'{OUT}/busways.js', 'w').write('window.METRO_BUSWAYS="' + base64.b64encode(bytes(out)).decode() + '"'); say('busways.js', len(out) * 4 // 3000, 'KB,', total, 'points')

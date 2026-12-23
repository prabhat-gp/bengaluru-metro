"""Which exit is best for each place, and the walk along real streets -> adds "walk" to net.js and writes walks.js.

  python build_walks.py WORK OUT        (after build_net.py and build_buses.py)

Does the same for the bus stops at the stations, and for the walk from the bus to the place: changes buses.js.

WORK: ov/wide.parquet (see README.md). Streets, footpaths, stairs and crossings are all used; flyovers and private ways count as longer.
The streets are kept in WORK/streets.pkl, so only the first run is slow. Delete that file after downloading new map data.
"""
import base64, heapq, json, math, os, pickle, re, sys, time
import numpy as np, shapely, pyarrow.parquet as pq

WORK, OUT = sys.argv[1], sys.argv[2]; t0 = time.time()
def say(*a): print(f'{time.time() - t0:5.1f}s', *a, flush=True)
to_m = lambda c: np.column_stack(((c[:, 0] - 77.5929) * 108480, -(c[:, 1] - 12.9757) * 110640)).astype(float)
FAR, LIMIT = 2600, 5200      # straight line that still counts as walking (same as in planner.js); longest street walk looked at
CROSS, UNNAMED = 80, 60      # crossing a road where the map shows no crossing, and an exit without a sign, have to be worth this many metres
SHUT = 15                    # so much shorter has to be the walk from a gate that is reported shut at times
SLOW = {'trunk': 1.15, 'primary': 1.05, 'steps': 1.3, 'track': 1.2, 'path': 1.1, 'unknown': 1.1}

src = open(f'{OUT}/net.js', encoding='utf-8').read(); N = json.loads(src[src.index('{'):]); ST = np.array([[s[4], s[5]] for s in N['st']], float); ENT = N['ent']; PL = N['places']
src = open(f'{OUT}/buses.js', encoding='utf-8').read(); B = json.loads(src[src.index('{'):]); STOP = B['stop']; AWAY = [B['xy'][i:i + 2] for i in range(0, len(B['xy']), 2)]; PT = PL + [[s[3], 'stop', s[1], s[2]] for s in STOP]     # bus stops come after the places


def streets():
    """street pieces near the stations, cut where they meet: ends, length, cost, points. Only the part that hangs together"""
    node, U, V, W, C, geoms = {}, [], [], [], [], []; f = pq.ParquetFile(f'{WORK}/ov/wide.parquet')
    for rg in range(f.num_row_groups):
        b = f.read_row_group(rg, columns=['bbox', 'class', 'subtype']); x = b['bbox'].combine_chunks(); m = to_m(np.column_stack([(x.field(k).to_numpy() + x.field(j).to_numpy()) / 2 for k, j in (('xmin', 'xmax'), ('ymin', 'ymax'))])); cl = b['class'].to_numpy(zero_copy_only=False)
        near = np.min(np.hypot(m[:, None, 0] - ST[None, :, 0], m[:, None, 1] - ST[None, :, 1]), 1); idx = np.nonzero((b['subtype'].to_numpy(zero_copy_only=False) == 'road') & (cl != 'motorway') & (near < 3600))[0]
        if not len(idx): continue
        t = f.read_row_group(rg, columns=['geometry', 'connectors', 'road_flags', 'access_restrictions']).take(idx); G = shapely.transform(shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False)), to_m); xy, own = shapely.get_coordinates(G, return_index=True); pts = np.split(xy, np.nonzero(np.diff(own))[0] + 1)
        con = t['connectors'].combine_chunks(); at, ids, off = con.flatten().field('at').to_numpy(), con.flatten().field('connector_id').to_pylist(), con.offsets.to_numpy(); off = off - off[0]
        for p, k, flags, acc, o0, o1 in zip(pts, cl[idx], t['road_flags'].to_pylist(), t['access_restrictions'].to_pylist(), off[:-1].tolist(), off[1:].tolist()):
            L = np.concatenate(([0], np.cumsum(np.hypot(*np.diff(p, axis=0).T)))); T = L[-1]; k = k or 'unknown'
            if T < .5: continue
            fl = {v for r in (flags or []) for v in (r['values'] or [])}; c = SLOW.get(k, 1)
            if 'is_bridge' in fl and k in ('trunk', 'primary', 'secondary', 'tertiary', 'unknown') and T > 120: c *= 6      # a flyover
            if 'is_under_construction' in fl: c *= 5
            for r in acc or []:
                w = r['when'] or {}
                if r['access_type'] == 'denied' and not w.get('heading'): c *= 20 if 'foot' in (w.get('mode') or []) else 1 if w.get('mode') or w.get('using') or w.get('vehicle') else 3
            cn = sorted(zip((at[o0:o1] * T).tolist(), ids[o0:o1]))
            for (a, u), (e, v) in zip(cn, cn[1:]):
                if e - a < 1e-3: continue
                m = (L > a + .05) & (L < e - .05); q = np.vstack(([np.interp(a, L, p[:, 0]), np.interp(a, L, p[:, 1])], p[m], [np.interp(e, L, p[:, 0]), np.interp(e, L, p[:, 1])]))
                U.append(node.setdefault(u, len(node))); V.append(node.setdefault(v, len(node))); W.append(e - a); C.append((e - a) * c); geoms.append(q)
    root = list(range(len(node)))
    def find(a):
        while root[a] != a: root[a] = root[root[a]]; a = root[a]
        return a
    for u, v in zip(U, V):
        a, b = find(u), find(v)
        if a != b: root[a] = b
    comp = np.array([find(u) for u in U]); keep = np.nonzero(comp == np.bincount(comp).argmax())[0].tolist(); new = {}
    pick = lambda l: [l[i] for i in keep]; U, V = [new.setdefault(u, len(new)) for u in pick(U)], [new.setdefault(v, len(new)) for v in pick(V)]
    return U, V, pick(W), pick(C), pick(geoms), len(new)


saved = f'{WORK}/streets.pkl'
if os.path.exists(saved): S = pickle.load(open(saved, 'rb'))
else: S = streets(); pickle.dump(S, open(saved, 'wb'), 5)
U, V, W, C, geoms, count = S; adj = [[] for _ in range(count)]; say(len(U), 'street pieces', count, 'corners')
for e, (u, v, c) in enumerate(zip(U, V, C)): adj[u].append((v, c, e)); adj[v].append((u, c, e))
lines = shapely.linestrings(np.vstack(geoms), indices=np.repeat(np.arange(len(geoms)), [len(g) for g in geoms])); tree = shapely.STRtree(lines)

def snap(P):
    """streets each point can step onto: piece, metres along it, metres to it, extra cost. The nearest one, and others just across the road"""
    pt = shapely.points(np.array(P, float)); near = tree.nearest(pt); out = []
    for q, j in zip(pt, near):
        d0 = float(shapely.distance(lines[j], q)); l = [(int(j), float(shapely.line_locate_point(lines[j], q)), d0, 0)]
        for i in tree.query(q, predicate='dwithin', distance=max(38, min(d0 + 25, 60))).tolist():
            if i != j: l.append((i, float(shapely.line_locate_point(lines[i], q)), float(shapely.distance(lines[i], q)), CROSS))
        out.append(sorted(l, key=lambda r: r[2] + r[3])[:14])
    return out
es, ps, ss, ws = snap([e[2:4] for e in ENT]), snap([p[2:4] for p in PT]), snap(ST), snap(AWAY); say('exits and places joined to the streets')

def cut(e, a, b):
    """points of one piece from a to b metres along it, in that direction"""
    p = geoms[e]; L = np.concatenate(([0], np.cumsum(np.hypot(*np.diff(p, axis=0).T)))); lo, hi = min(a, b), max(a, b); m = (L > lo) & (L < hi); at = lambda d: [np.interp(d, L, p[:, 0]), np.interp(d, L, p[:, 1])]; q = np.vstack((at(lo), p[m], at(hi))); return q if a <= b else q[::-1]

def thin(q, tol=3.0):
    """drop points that hardly matter, deciding from the start of the walk: walks that begin alike stay alike, which saves space"""
    keep, a = [0], 0
    for b in range(2, len(q)):
        s = q[b] - q[a]; m = math.hypot(*s) or 1; d = q[a + 1:b] - q[a]
        if np.abs(d[:, 0] * s[1] - d[:, 1] * s[0]).max() / m > tol: a = b - 1; keep.append(a)
    return q[keep + [len(q) - 1]]

# ---------- from every station outwards ----------
D2 = np.hypot(np.array([[p[2] for p in PL]]).T - ST[:, 0], np.array([[p[3] for p in PL]]).T - ST[:, 1]); want = [[] for _ in ST]
for i, d in enumerate(D2):                                      # the same few stations the planner tries: see reach() in planner.js
    o = np.argsort(d, kind='stable')[:4]; m = d[o[0]]
    for s in o:
        if d[s] <= m + 900 and d[s] <= max(1800, m * 1.6) and d[s] <= FAR: want[s].append(i)
for i, b in enumerate(STOP): want[b[0]].append(len(PL) + i)
mine = [[k for k, e in enumerate(ENT) if e[0] == s] for s in range(len(ST))]; walk, paths, lost, info = [[] for _ in PT], {}, 0, []
key = lambda t: re.sub(r'[^a-z0-9]', '', t.lower())
def signed(i, s):
    """exits whose sign names this place, if that says anything: not when every exit does"""
    a = key(PL[i][0]); hit = [j for j in mine[s] if len(a) > 5 and ENT[j][4] and (a in key(ENT[j][4]) or key(ENT[j][4]) in a and len(key(ENT[j][4])) > 7)]; return hit if len({ENT[j][4] for j in hit}) < len({ENT[j][4] for j in mine[s]}) else []
OVER = {o['k']: o for o in N['over']}; bridge = {k: sum(math.dist(o['p'][i:i + 2], o['p'][i + 2:i + 4]) for i in range(0, len(o['p']) - 2, 2)) for k, o in OVER.items() if 'p' in o}     # metres over the foot bridge, from the door of the station to the street
plain = lambda s, k: ENT[k][1] or ENT[k][4] or k in bridge or not any(ENT[j][1] for j in mine[s])
exits_of = lambda s, only=None: [(k, es[k], ENT[k][2:4], bridge.get(k, 0) + (0 if plain(s, k) else UNNAMED) + (SHUT if OVER.get(k, {}).get('shut') else 0)) for k in only or mine[s]] or [(-1, ss[s], ST[s].tolist(), 0)]
def explore(start, pl):
    """shortest walks from any of the starting points (exits of a station, or one bus stop) to places: {place: (metres, exit, points)}"""
    out = {}
    D, prev, H, on = {}, {}, [], {}
    for k, l, at, more in start:
        for e, a, off, x in l:
            c0 = off * 1.2 + x + more; on.setdefault(e, []).append((k, a, c0, at))
            for n, d in ((U[e], a), (V[e], W[e] - a)):
                c = c0 + d / W[e] * C[e]
                if c < D.get(n, 1e18): D[n] = c; prev[n] = (None, (e, a, at, k)); heapq.heappush(H, (c, n))
    while H:
        c, u = heapq.heappop(H)
        if c > D[u] or c > LIMIT: continue
        for v, w, e in adj[u]:
            if c + w < D.get(v, 1e18): D[v] = c + w; prev[v] = (u, e); heapq.heappush(H, (c + w, v))
    for i in pl:
        door = PT[i][2:4]; best = (1e18,)
        for e, a, off, x in ps[i]:
            for n, d in ((U[e], a), (V[e], W[e] - a)):
                c = D.get(n, 1e18) + d / W[e] * C[e] + off * 1.2 + x
                if c < best[0]: best = (c, n, e, a, off, None)
            for k, a2, c0, at in on.get(e, []):                 # both on the same piece of street
                c = c0 + abs(a - a2) / W[e] * C[e] + off * 1.2 + x
                if c < best[0]: best = (c, None, e, a, off, (k, a2, at))
        if best[0] > 1e17: continue
        _, n, e, a, off, same = best
        if same: k, a2, at = same; parts = [np.array([at]), cut(e, a2, a)]
        else:
            parts = [cut(e, 0 if n == U[e] else W[e], a)]
            while prev[n][0] is not None: u, e1 = prev[n]; g = geoms[e1]; parts.append(g if U[e1] == u else g[::-1]); n = u
            e2, a2, at, k = prev[n][1]; parts += [cut(e2, a2, 0 if n == U[e2] else W[e2]), np.array([at])]; parts.reverse()
        q = np.vstack(parts + ([np.array([door])] if off < 45 else [])); q = q[np.concatenate(([True], np.hypot(*np.diff(q, axis=0).T) > .5))]; m = float(np.hypot(*np.diff(q, axis=0).T).sum()) + (off * 1.2 if off >= 45 else 0) + bridge.get(k, 0)
        out[i] = (m, k, thin(q) if len(q) > 1 else None, m / max(80, math.dist(at, door)))
    return out
follow = kept = 0
for s, pl in enumerate(want):
    if not pl: continue
    got = explore(exits_of(s), pl); by = {}
    for i in pl:                                                # people follow the signs, so a sign that names the place wins, unless that is a much longer walk
        h = i < len(PL) and signed(i, s)
        if h and i in got:
            if got[i][1] in h: kept += 1
            else: by.setdefault(tuple(h), []).append(i)
    for h, l in by.items():
        for i, g in explore(exits_of(s, list(h)), l).items():
            if g[0] < got[i][0] + 400: got[i] = g; follow += 1
            else: print('   sign ignored, much longer:', PL[i][0], N['st'][s][1], [ENT[j][1] for j in h], round(g[0]), 'instead of', round(got[i][0]))
    for i in pl:
        if i not in got: lost += 1; k = min(mine[s], key=lambda j: math.dist(ENT[j][2:4], PT[i][2:4]), default=-1); walk[i].append((s, k, round(math.dist(ST[s], PT[i][2:4]) * 1.3))); continue
        m, k, q, x = got[i]; walk[i].append((s, k, round(m))); info.append((x, m, i, s, k))
        if q is not None: paths[s, i] = q
r = np.array([x[0] for x in info]); say(sum(map(len, walk)), 'walks,', lost, 'without a street; street walk / straight line', np.percentile(r, [10, 50, 90, 99]).round(2)); print('   longest detours', [(round(x[0], 1), round(x[1]), PT[x[2]][0], N['st'][x[3]][1], ENT[x[4]][1] if x[4] >= 0 else '-') for x in sorted(info, reverse=True)[:8]])

say('signs that name a place:', kept, 'already the shortest walk,', follow, 'chosen because of the sign')

# ---------- write. net.js: for each place 1 letter for how many walks, then 4 per walk: station, exit of that station, metres (2) ----------
ch = lambda v: chr(35 + v); code = ''
for w in walk[:len(PL)]:
    code += ch(len(w))
    for s, k, m in w: code += ch(s) + ch(mine[s].index(k) if k >= 0 else 91) + ch(m // 92) + ch(m % 92)
N['walk'] = code; js = 'window.METRO_NET=' + json.dumps(N, separators=(',', ':'), ensure_ascii=False); open(f'{OUT}/net.js', 'w', encoding='utf-8').write(js)
# walks.js: by station, then place. Each walk repeats the start of an earlier one: how far back that is (0 = none), how many points are shared, then the new points in steps of 2 m
out = bytearray()
def num(v):
    while v > 127: out.append(v & 127 | 128); v >>= 7
    out.append(v)
zig = lambda v: v * 2 if v >= 0 else -v * 2 - 1
for s, pl in enumerate(want):
    done = []
    for i in pl:
        p = paths.get((s, i)); q = [tuple(v) for v in np.round(p / 2).astype(int).tolist()] if p is not None else []; q = [v for j, v in enumerate(q) if not j or v != q[j - 1]]; ref, same = 0, 0
        for back, o in enumerate(reversed(done), 1):
            n = 0
            while n < len(o) and n < len(q) and o[n] == q[n]: n += 1
            if n > same: ref, same = back, n
        done.append(q); num(ref); num(same) if ref else None; num(len(q) - same); last = q[same - 1] if same else (0, 0)
        for v in q[same:]: num(zig(v[0] - last[0])); num(zig(v[1] - last[1])); last = v
# ---------- the walk between the bus and the place ----------
num2 = lambda t, i: (ord(t[i]) - 35) * 92 + ord(t[i + 1]) - 35; ends, i = [], 0     # the stop near a place, for every link: see build_buses.py for how links are written
while i < len(B['link']): ends.append(num2(B['link'], i + 2)); i += 14 + (ord(B['link'][i + 14]) - 35) * 2 + 1
t, i, plan, pairs = B['plan'], 0, [], []; seen = {}
for p in range(len(PL)):
    for d in (0, 1):
        n = ord(t[i]) - 35; i += 1; l = []
        for _ in range(n): k = num2(t, i); l.append([k, ord(t[i + 2]) - 35]); i += 3; seen.setdefault((ends[k], p), len(seen))
        plan.append(l)
by = {}; real = {}
for a, p in seen: by.setdefault(a, []).append(p)
for a, l in by.items():
    if ws[a][0][2] > 60: continue                               # no streets in the data so far from the metro
    for p, g in explore([(-1, ws[a], AWAY[a], 0)], [p for p in l if ps[p][0][2] < 160]).items(): real[a, p] = g
for a, p in seen:
    g = real.get((a, p)); q = [tuple(v) for v in np.round(g[2] / 2).astype(int).tolist()] if g and g[2] is not None else []; q = [v for j, v in enumerate(q) if not j or v != q[j - 1]]; num(len(q)); last = tuple(round(v / 2) for v in AWAY[a])
    for v in q: num(zig(v[0] - last[0])); num(zig(v[1] - last[1])); last = v
B['plan'] = ''.join(ch(len(l)) + ''.join(ch(k // 92) + ch(k % 92) + ch(min(91, max(1, math.ceil(real[ends[k], j // 2][0] / 75))) if (ends[k], j // 2) in real else m) for k, m in l) for j, l in enumerate(plan)); say(len(seen), 'walks from a bus to a place,', len(real), 'along streets')
B['foot'] = ''.join(ch(mine[s].index(k) if k >= 0 else 91) + ch(m // 92) + ch(m % 92) for (s, k, m), in walk[len(PL):]); js = 'window.METRO_BUS=' + json.dumps(B, separators=(',', ':'), ensure_ascii=False); open(f'{OUT}/buses.js', 'w', encoding='utf-8').write(js); say('buses.js', len(js.encode()) // 1000, 'KB; bus stops: metres from the exit', np.percentile([w[0][2] for w in walk[len(PL):]], [10, 50, 90, 100]).round())
open(f'{OUT}/walks.js', 'w').write('window.METRO_WALKS="' + base64.b64encode(bytes(out)).decode() + '"'); say('walks.js', len(out) * 4 // 3000, 'KB, net.js', len(js.encode()) // 1000, 'KB')

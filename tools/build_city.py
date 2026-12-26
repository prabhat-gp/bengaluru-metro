"""Turns raw map data into the small files the 3D view streams.

  python tools/build_city.py CITY WORK

WORK holds the downloads (see README.md): ov/building.parquet, ov/segment.parquet, ov/wide_water.parquet, heights.npz, sat.png, net.json
public/data/CITY gets city/ with one small .bin file per 2 km block (buildings, roads, trees), plus far.bin: big buildings, roads.bin: main
roads, and base.json: how built-up each 200 m square is, for the whole city. Far views need only those.

Units are metres from the middle of the city: x to the east, z to the south.
"""
import base64, glob, json, math, multiprocessing as mp, os, pickle, struct, sys, time
import numpy as np, pyarrow.parquet as pq, shapely
from PIL import Image, ImageDraw
from build_roads import main_roads
from city import read_city

CITY, WORK = read_city(sys.argv[1]), sys.argv[2]
OUT = str(CITY.data)
LON0, LAT0, KX, KZ = CITY.lon, CITY.lat, CITY.metresPerLon, CITY.metresPerLat
X0, X1, Z0, Z1 = CITY.west, CITY.east, CITY.north, CITY.south          # area covered
CELL, BLOCK = 1000, 2000
FAR_BUILDINGS = 42000
SAT = (CITY.pictures['soil'][0], CITY.pictures['soil'][1], CITY.pictures['soil'][0] + CITY.pictures['soil'][2], CITY.pictures['soil'][1] + CITY.pictures['soil'][2])  # what sat.png shows
OWN = json.loads((CITY.folder / 'build.json').read_text(encoding='utf-8')) if (CITY.folder / 'build.json').exists() else {}
TOWERS = OWN.get('towers', [])                          # towers the map data gets wrong: lat, lon, width, depth, angle, height
MODELS = OWN.get('models', [])                          # drawn as their own models by the 3D view, so their boxes are left out: lat, lon, radius
UNDER = OWN.get('under', [])                            # outlines of underground stations without the mark that says so: lat, lon, radius
t0 = time.time()
def say(*a): print(f'{time.time() - t0:5.1f}s', *a, flush=True)
def to_m(c): return np.column_stack(((c[:, 0] - LON0) * KX, -(c[:, 1] - LAT0) * KZ))


def height_map():
    """metres, from the 90 m squares of get_heights.py. A square without buildings takes the mean of those around it"""
    data = np.load(f'{WORK}/heights.npz'); a = data['heights'] / 10; (sx, sy), west, north = data['step'], data['west'], data['north']
    for _ in range(3):
        p = np.pad(a, 1); known = np.pad((a > 0).astype(float), 1); total = sum(np.roll(p, (i, j), (0, 1)) for i in (-1, 0, 1) for j in (-1, 0, 1)); n = sum(np.roll(known, (i, j), (0, 1)) for i in (-1, 0, 1) for j in (-1, 0, 1)); a = np.where(a > 0, a, (total / np.maximum(n, 1))[1:-1, 1:-1])
    def look(x, z):
        lat, lon = LAT0 - z / KZ, LON0 + x / KX
        return a[np.clip(((north - lat) / sy).astype(int), 0, a.shape[0] - 1), np.clip(((lon - west) / sx).astype(int), 0, a.shape[1] - 1)]
    return look


def split(g, ang):
    """an L, U or T shaped plan becomes a few boxes in the same direction"""
    c, s = math.cos(ang), math.sin(ang)
    r = shapely.transform(g, lambda p: np.column_stack((p[:, 0] * c + p[:, 1] * s, -p[:, 0] * s + p[:, 1] * c)))
    out = []
    def go(q, depth):
        A = shapely.area(q)
        if A < 45: return
        x0, y0, x1, y1 = shapely.bounds(q); w, d = x1 - x0, y1 - y0
        if depth == 0 or A / (w * d) > .86:
            k = math.sqrt(min(1, A / (w * d))) if A / (w * d) < .8 else 1
            mx, my = (x0 + x1) / 2, (y0 + y1) / 2; out.append((mx * c - my * s, mx * s + my * c, w * k, d * k, A)); return
        if w > d: m = (x0 + x1) / 2; h = ((x0, y0, m, y1), (m, y0, x1, y1))
        else: m = (y0 + y1) / 2; h = ((x0, y0, x1, m), (x0, m, x1, y1))
        for b in h: go(shapely.clip_by_rect(q, *b), depth - 1)
    go(r, 3); return out


def boxes(part):
    """footprints of one half of the file -> x, z, width, depth, angle, area, height hint, floors hint, kind"""
    k, n = part; f = pq.ParquetFile(f'{WORK}/ov/building.parquet'); out = []
    for rg in range(k, f.num_row_groups, n):
        t = f.read_row_group(rg, columns=['geometry', 'height', 'num_floors', 'class', 'is_underground', 'level'])
        g = shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False)); H = t['height'].to_numpy(zero_copy_only=False).astype(float); F = t['num_floors'].to_numpy(zero_copy_only=False).astype(float)
        low = np.isin(np.array(t['class'].to_pylist(), dtype=object).astype(str), ['roof', 'shed', 'garage', 'garages', 'industrial', 'warehouse', 'hangar', 'carport', 'greenhouse', 'stadium', 'grandstand'])
        rail = np.array(t['class'].to_pylist(), dtype=object) == 'train_station'; below = rail & (np.array([v or 0 for v in t['level'].to_pylist()]) < 0) | np.array([bool(v) for v in t['is_underground'].to_pylist()])
        g = shapely.transform(g, to_m); A = shapely.area(g); b = shapely.bounds(g); cx, cz = (b[:, 0] + b[:, 2]) / 2, (b[:, 1] + b[:, 3]) / 2
        ok = (A > 20) & (A < 90000) & (cx > X0) & (cx < X1) & (cz > Z0) & (cz < Z1) & ~below
        for la, lo, rad in UNDER: ok &= ~(rail & (np.hypot(cx - (lo - LON0) * KX, cz + (la - LAT0) * KZ) < rad))
        g, A, H, F, low = g[ok], A[ok], H[ok], F[ok], low[ok]
        o = shapely.oriented_envelope(g); good = (shapely.get_type_id(o) == 3); g, A, H, F, low, o = g[good], A[good], H[good], F[good], low[good], o[good]
        p = shapely.get_coordinates(shapely.get_exterior_ring(o)).reshape(-1, 5, 2); e, q = p[:, 1] - p[:, 0], p[:, 2] - p[:, 1]
        w, d = np.hypot(*e.T), np.hypot(*q.T); an = np.arctan2(e[:, 1], e[:, 0]); c = (p[:, 0] + p[:, 2]) / 2; fill = np.clip(A / np.maximum(w * d, 1), .3, 1)
        cut = (A > 350) & (fill < .8); k2 = np.sqrt(np.where(fill < .9, fill, 1))
        r = np.column_stack((c, w * k2, d * k2, an, A, H, F, low)); out.append(r[~cut])
        for i in np.nonzero(cut)[0]:
            s = split(g[i], an[i]); out.append(np.array([(x, z, a, b2, an[i], A[i], H[i], F[i], low[i]) for x, z, a, b2, _ in s]).reshape(-1, 9))
    return np.vstack(out)


def heights(B, look, rng):
    x, z, w, d, _, A, H, F, low = B.T; n = len(B); r = rng.random(n); m = np.maximum(look(x, z), 3.5)
    big = np.clip((A - 60) / 340, 0, 1); base = m * (.7 + .55 * r); h = np.minimum(base, 7.5 + 7 * r) * (1 - big) + base * 1.12 * big
    h = np.minimum(h, 4.2 * np.minimum(w, d) + 2); h = np.where(low > 0, np.clip(h, 4, 11), h); h = np.maximum(1, np.round(h / 3.2)) * 3.2 + .7 + .4 * r
    h = np.where(F > 0, F * 3.2 + 1, h); return np.clip(np.where(H > 0, H, h), 3, 200)


def q_size(v): return np.clip(np.round(np.sqrt(np.clip(v, 0, 160) / 160) * 255), 1, 255).astype(np.uint8)
def q_ang(a): return np.round((a % math.pi) / math.pi * 256).astype(int).astype(np.uint8)
def q_high(h): return np.clip(np.round(np.sqrt(h / 200) * 255), 1, 255).astype(np.uint8)


ROAD = {'motorway': 0, 'trunk': 1, 'primary': 2, 'secondary': 3, 'tertiary': 4, 'residential': 5, 'unclassified': 5, 'living_street': 5, 'unknown': 5, 'service': 6}
def roads(_):
    """polylines cut into 1 km cells: {cell: [(class, oneway, points)]}"""
    t = pq.read_table(f'{WORK}/ov/segment.parquet', columns=['class', 'subtype', 'geometry', 'access_restrictions', 'road_flags']); cl = t['class'].to_pylist(); sub = t['subtype'].to_pylist(); acc = t['access_restrictions'].to_pylist(); fl = t['road_flags'].to_pylist()
    keep = np.array([s == 'road' and c in ROAD and not any('is_tunnel' in (f['values'] or []) for f in (r or [])) for s, c, r in zip(sub, cl, fl)]); idx = np.nonzero(keep)[0]
    one = lambda a: any(r['access_type'] == 'denied' and r.get('when') and r['when'].get('heading') == 'backward' and not r['when'].get('mode') for r in (a or []))
    code = np.array([ROAD[cl[i]] for i in idx]); ow = np.array([one(acc[i]) for i in idx]); g = shapely.transform(shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False)[idx]), to_m); L = shapely.length(g); ok = (L > 12) & ~((code == 6) & (L < 45)); g, code, ow = g[ok], code[ok], ow[ok]
    cells = {}
    for c in range(7):
        for w in (False, True):
            s = g[(code == c) & (ow == w)]
            if not len(s): continue
            # two-way streets are joined end to end to save space; one-way ones keep their direction
            s = shapely.get_parts(shapely.line_merge(shapely.multilinestrings(s), directed=w)); s = shapely.simplify(s, .9)
            xy, ix = shapely.get_coordinates(s, return_index=True); cut = np.nonzero(np.diff(ix))[0] + 1
            for p in np.split(xy, cut):
                # long straights get extra points: steps are stored in one byte, and cells need a point near their edge
                n = np.maximum(1, np.ceil(np.hypot(*np.diff(p, axis=0).T) / 110)).astype(int); q = [p[0]]
                for a, b, k in zip(p[:-1], p[1:], n): q.extend(a + (b - a) * j / k for j in range(1, k + 1))
                q = np.array(q); mid = np.floor((q[:-1] + q[1:]) / 2 / CELL).astype(int); st = 0
                for i in range(1, len(mid) + 1):
                    if i == len(mid) or (mid[i] != mid[st]).any() or i - st > 200: cells.setdefault(tuple(mid[st]), []).append((c, w, q[st:i + 1])); st = i
    return cells


class Mask:
    """which 3 m squares are taken by a building or a road"""
    S = 3
    def __init__(self): self.w, self.h = (X1 - X0) // self.S, (Z1 - Z0) // self.S; self.m = np.zeros((self.h, self.w), np.uint8)
    def put(self, x, z):
        i, j = ((x - X0) / self.S).astype(int), ((z - Z0) / self.S).astype(int); ok = (i >= 0) & (j >= 0) & (i < self.w) & (j < self.h); self.m[j[ok], i[ok]] = 1
    def free(self, x, z): return self.m[np.clip(((z - Z0) / self.S).astype(int), 0, self.h - 1), np.clip(((x - X0) / self.S).astype(int), 0, self.w - 1)] == 0
    def boxes(self, x, z, w, d, a):
        c, s = np.cos(a), np.sin(a); nu, nv = np.minimum(np.ceil(w / 2.6), 40).astype(int) + 1, np.minimum(np.ceil(d / 2.6), 40).astype(int) + 1; k = nu * 64 + nv; o = np.argsort(k); cut = np.nonzero(np.diff(k[o]))[0] + 1
        for g in np.split(o, cut):
            u, v = np.meshgrid(np.linspace(-.5, .5, nu[g[0]]), np.linspace(-.5, .5, nv[g[0]])); p, q = u.ravel()[None] * (w[g, None] + 2), v.ravel()[None] * (d[g, None] + 2)
            self.put((x[g, None] + p * c[g, None] - q * s[g, None]).ravel(), (z[g, None] + p * s[g, None] + q * c[g, None]).ravel())


def trees(cells, mask, solid, rng, far_from_line):
    """tree positions from how green and dark the satellite picture is, plus rows along streets"""
    a = np.asarray(Image.open(f'{WORK}/sat.png').convert('RGB')).astype(float); R, G, Bl = a[..., 0], a[..., 1], a[..., 2]; H, W = R.shape
    green = np.clip((340 - R - G - Bl) / 140, 0, 1) * np.clip((G - R + 15) / 22, 0, 1) * (Bl - R < 9)
    def look(x, z):
        i, j = ((x - SAT[0]) / (SAT[2] - SAT[0]) * W).astype(int), ((z - SAT[1]) / (SAT[3] - SAT[1]) * H).astype(int); ok = (i >= 0) & (j >= 0) & (i < W) & (j < H); v = np.zeros(len(x)); v[ok] = green[j[ok], i[ok]]; return v
    out = []
    for z0 in range(Z0, Z1, 2000):                      # canopy: a jittered 9 m grid, thinned by greenness
        gx, gz = np.meshgrid(np.arange(X0, X1, 9.), np.arange(z0, z0 + 2000, 9.)); x, z = (v.ravel() + rng.uniform(-4, 4, v.size) for v in (gx, gz)); t = look(x, z); k = rng.random(len(x)) < t * .62 * far_from_line(x, z); x, z, t = x[k], z[k], t[k]; k = mask.free(x, z); out.append(np.column_stack((x[k], z[k], t[k], np.zeros(k.sum()))))
    P, N, C = [], [], []                                # streets: a tree every so often on both kerbs
    for v in cells.values():
        for c, one, p in v:
            if c in (0, 6): continue
            d = np.diff(p, axis=0); L = np.hypot(*d.T)
            for q, e, l in zip(p, d, L):
                if l < 8: continue
                n = int(l // 11)
                if n: f = (np.arange(n) + .5) / n; P.append(q + e * f[:, None]); N.append(np.tile([-e[1] / l, e[0] / l], (n, 1))); C.append(np.full(n, c))
    P, N, C = np.vstack(P), np.vstack(N), np.concatenate(C); half = np.array([0, 9.5, 8.6, 7.6, 6.6, 3.4, 0])[C]
    for side in (-1, 1):
        x, z = (P + N * (side * (half * .86 + rng.uniform(0, 1.2, len(P))))[:, None] + rng.uniform(-1, 1, P.shape)).T; t = look(x, z); k = rng.random(len(x)) < np.where(C <= 4, .30, .15) + t * .55; x, z, t = x[k], z[k], t[k]; k = solid.free(x, z); out.append(np.column_stack((x[k], z[k], t[k], np.ones(k.sum()))))
    T = np.vstack(out); T = T[(T[:, 0] > X0) & (T[:, 0] < X1) & (T[:, 1] > Z0) & (T[:, 1] < Z1)]; return T[rng.permutation(len(T))]


if __name__ == '__main__':
    os.makedirs(f'{OUT}/city', exist_ok=True); net = json.load(open(f'{WORK}/net.json')); look = height_map()
    saved = f'{WORK}/shapes.pkl'                        # reading the raw files is the slow part; delete this file after a new download
    if os.path.exists(saved): B, cells = pickle.load(open(saved, 'rb'))[:2]
    else:
        with mp.get_context('spawn').Pool(2) as pool:
            r = pool.map_async(roads, [0]); B = np.vstack(pool.map(boxes, [(0, 2), (1, 2)])); cells = r.get()[0]
        pickle.dump((B, cells), open(saved, 'wb'), 5)
    say('shapes ready'); rng = np.random.default_rng(4); h = heights(B, look, rng)
    own = np.ones(len(B), bool)
    if TOWERS: T = np.array(TOWERS); tx, tz = (T[:, 1] - LON0) * KX, -(T[:, 0] - LAT0) * KZ; B = np.vstack((B, np.column_stack((tx, tz, T[:, 2:5], T[:, 2] * T[:, 3], T[:, 5], np.full((len(T), 2), [np.nan, 0]))))); h = np.append(h, T[:, 5]); own = np.ones(len(B), bool)
    for la, lo, rad in MODELS: own &= np.hypot(B[:, 0] - (lo - LON0) * KX, B[:, 1] + (la - LAT0) * KZ) > rad
    B, h = B[own], h[own]; say(len(B), 'boxes, heights p50/p90/p99', np.percentile(h, [50, 90, 99]).round(1))
    # nothing may stand on the elevated track or inside a station
    up = [shapely.linestrings(p) for p in net['elevated']]; zone = shapely.union_all([shapely.buffer(u, 7.5) for u in up] + [shapely.buffer(shapely.linestrings(s), 13, cap_style='flat') for s in net['station_axes']]); shapely.prepare(zone)
    c, s = np.cos(B[:, 4]), np.sin(B[:, 4]); hw, hd = B[:, 2] / 2, B[:, 3] / 2; near = np.nonzero(shapely.dwithin(zone, shapely.points(B[:, 0], B[:, 1]), 90))[0]
    crn = np.stack([np.column_stack((B[near, 0] + i * hw[near] * c[near] - j * hd[near] * s[near], B[near, 1] + i * hw[near] * s[near] + j * hd[near] * c[near])) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 1)
    hit = near[shapely.intersects(zone, shapely.polygons(crn))]; keep = np.ones(len(B), bool); keep[hit] = False; B, h = B[keep], h[keep]; say('cleared from the track', len(hit))
    # small buildings right on an exit are its own stairs and lift, which the 3D view draws itself
    small = B[:, 5] < 1300; keep = np.ones(len(B), bool)
    ways = shapely.get_coordinates(shapely.segmentize(shapely.multilinestrings([shapely.linestrings(p) for p in net['bridges']]), 2.5)) if net['bridges'] else np.zeros((0, 2))    # and nothing small stands in the way of a foot bridge
    for ex, ez in [*net['exits'], *ways.tolist()]:
        i = np.nonzero(small & (np.abs(B[:, 0] - ex) < 60) & (np.abs(B[:, 1] - ez) < 60))[0]; c, s, dx, dz = np.cos(B[i, 4]), np.sin(B[i, 4]), ex - B[i, 0], ez - B[i, 1]; keep[i[(np.abs(dx * c + dz * s) < B[i, 2] / 2 + 2.5) & (np.abs(dz * c - dx * s) < B[i, 3] / 2 + 2.5)]] = False
    say('cleared from exits', int((~keep).sum())); B, h = B[keep], h[keep]
    x, z, w, d, an, A = B.T[:6]; imp = w * d * (h + 6)
    # trees go where there is no building, road or track
    mask = Mask(); mask.boxes(x, z, w, d, an); track = shapely.get_coordinates(shapely.segmentize(shapely.multilinestrings(up), 3))
    for o1 in range(-10, 11, 3):
        for o2 in range(-10, 11, 3): mask.put(track[:, 0] + o1, track[:, 1] + o2)
    axes = shapely.union_all([shapely.linestrings(s) for s in net['station_axes']]); hall = shapely.get_coordinates(shapely.segmentize(axes, 3))                  # nor under the edge of a station
    for o1 in range(-15, 16, 3):
        for o2 in range(-15, 16, 3):
            if o1 * o1 + o2 * o2 < 260: mask.put(hall[:, 0] + o1, hall[:, 1] + o2)
    for o1 in range(-4, 5, 2):
        for o2 in range(-4, 5, 2): mask.put(ways[:, 0] + o1, ways[:, 1] + o2)
    solid = Mask(); solid.m = mask.m.copy()             # street trees may stand at the kerb, but not inside a house
    for c0 in range(7):
        ps = [p for v in cells.values() for c1, _, p in v if c1 == c0]; r1 = (9, 8, 7.5, 6.5, 5.5, 2.6, 2)[c0]
        if not ps: continue
        q = shapely.get_coordinates(shapely.segmentize(shapely.linestrings(np.vstack(ps), indices=np.repeat(np.arange(len(ps)), [len(p) for p in ps])), 2.8))
        for o in np.arange(-r1, r1 + .1, 2.6): mask.put(q[:, 0] + o, q[:, 1]); mask.put(q[:, 0], q[:, 1] + o)
    say('map of free ground, taken', round(float(mask.m.mean()), 3)); sheet = Image.new('1', (mask.w, mask.h)); pen = ImageDraw.Draw(sheet)
    for g in shapely.get_parts(shapely.intersection(shapely.transform(shapely.from_wkb(pq.read_table(f'{WORK}/ov/wide_water.parquet', columns=['geometry'])['geometry'].to_numpy(zero_copy_only=False)), to_m), shapely.box(X0, Z0, X1, Z1))):
        if shapely.get_type_id(g) != 3 or g.is_empty: continue
        for ring, wet in ((g.exterior, 1), *((r, 0) for r in g.interiors)): pen.polygon([((x_ - X0) / mask.S, (z_ - Z0) / mask.S) for x_, z_ in ring.coords], fill=wet)
    sea = np.asarray(sheet).astype(np.uint8); mask.m |= sea; solid.m |= sea; say('with water', round(float(mask.m.mean()), 3))
    line = shapely.multilinestrings(up); gx, gz = np.meshgrid(np.arange(X0, X1 + 1, 500.), np.arange(Z0, Z1 + 1, 500.)); dl = shapely.distance(line, shapely.points(gx.ravel(), gz.ravel())).reshape(gx.shape)
    near_line = lambda x, z: np.interp(dl[np.clip(((z - Z0) / 500).round().astype(int), 0, dl.shape[0] - 1), np.clip(((x - X0) / 500).round().astype(int), 0, dl.shape[1] - 1)], [0, 3000, 7000], [1, .8, .3])
    T = trees(cells, mask, solid, rng, near_line); say('trees', len(T))
    street, t = T[:, 3] > 0, T[:, 2]; k = rng.random(len(T)); kind = np.select([k < .42, k < .61, k < .77, k < .84, k < .875, k < .91], [0, 1, 2, 3, 4, 5], 6)  # round, umbrella, tall, palm, red, pink, bush
    size = np.select([kind == 0, kind == 1, kind == 2, kind == 3, kind == 6], [rng.uniform(7, 13, len(T)), rng.uniform(10, 17, len(T)), rng.uniform(12, 20, len(T)), rng.uniform(10, 16, len(T)), rng.uniform(3, 6, len(T))], rng.uniform(7, 11, len(T))) * np.where(street, .85, 1)
    tix, tiz = np.floor(T[:, 0] / CELL).astype(int), np.floor(T[:, 1] / CELL).astype(int); trec = np.column_stack((np.floor((T[:, 0] - tix * CELL) * .256), np.floor((T[:, 1] - tiz * CELL) * .256), kind * 32 + np.clip((size - 3) / .57, 0, 31).astype(int))).astype(np.uint8); o = np.lexsort((tiz, tix)); trec, tk = trec[o], (tix * 1000 + tiz)[o];
    tu, tf, tc = np.unique(tk, return_index=True, return_counts=True)
    # no train may run through the crown of a tree: beside the track a tree is narrow enough to stay clear of it, or low enough to stay under it. Looked at where the 3D view will put it
    nr = np.arange(len(trec)) - np.repeat(tf, tc); r = (nr * 73 + trec[:, 0]) & 255; px, pz = tix[o] * CELL + (trec[:, 0] + (r & 7) / 8) * 3.90625, tiz[o] * CELL + (trec[:, 1] + (r >> 3 & 7) / 8) * 3.90625
    lines_ = shapely.union_all(up); shapely.prepare(lines_); foot = shapely.multipoints(ways if len(ways) else [(1e7, 1e7)]); shapely.prepare(foot); pts = shapely.points(px, pz); i = np.nonzero(shapely.dwithin(lines_, pts, 28) | shapely.dwithin(foot, pts, 12))[0]; room = np.maximum(np.minimum(np.minimum(shapely.distance(lines_, pts[i]) - 7, shapely.distance(axes, pts[i]) - 11), shapely.distance(foot, pts[i]) - 2.5), 0); kd = trec[i, 2] >> 5; tall = 3 + (trec[i, 2] & 31) * .57
    fit = np.maximum(np.minimum(tall, room / (np.array([1.08, 1.55, .62, .98, 1.4, 1.15, 1.7])[kd] * .54)), np.minimum(tall, 7)); say('trees kept clear of the trains', int((fit < tall - .1).sum())); trec[i, 2] = kd * 32 + np.clip((fit - 3) / .57 + 1e-6, 0, 31).astype(int)
    tw = {k: (f, n) for k, f, n in zip(tu.tolist(), tf.tolist(), tc.tolist())}
    ix, iz = np.floor(x / CELL).astype(int), np.floor(z / CELL).astype(int); order = np.lexsort((-imp, iz, ix)); x, z, w, d, an, h, imp, ix, iz = (v[order] for v in (x, z, w, d, an, h, imp, ix, iz))
    fx, fz = np.clip(np.round((x - ix * CELL) * 4), 0, 4095).astype(int), np.clip(np.round((z - iz * CELL) * 4), 0, 4095).astype(int)
    rec = np.column_stack((fx & 255, fx >> 8 | (fz & 15) << 4, fz >> 4, q_size(w), q_size(d), q_ang(an), q_high(h))).astype(np.uint8)
    key = ix * 1000 + iz; uq, first, cnt = np.unique(key, return_index=True, return_counts=True); where = {(k // 1000 if k % 1000 < 500 else k // 1000 + 1, k % 1000 if k % 1000 < 500 else k % 1000 - 1000): (f, n) for k, f, n in zip(uq.tolist(), first.tolist(), cnt.tolist())}
    names, sizes, nroad = [], [], 0
    for bx in range(X0 // BLOCK, X1 // BLOCK):
        for bz in range(Z0 // BLOCK, Z1 // BLOCK):
            head, body = [], b''
            for j in (0, 1):
                for i in (0, 1):
                    k = (bx * 2 + i, bz * 2 + j); f, n = where.get(k, (0, 0)); R = b''
                    rs = cells.get(k, []); ox, oz = k[0] * CELL, k[1] * CELL
                    for c1, w1, p in rs:
                        a = np.round(p - (ox, oz)).astype(int); st = np.diff(a, axis=0)
                        if len(a) < 2 or np.abs(st).max() > 127 or a[0].min() < -300: continue
                        R += struct.pack('<BBhh', c1 | (128 if w1 else 0), len(a), *a[0].tolist()) + st.astype(np.int8).tobytes(); nroad += 1
                    a, m = tw.get(k[0] * 1000 + k[1], (0, 0)); m = min(m, 6500); head += [n, len(R), m]; body += rec[f:f + n].tobytes() + R + trec[a:a + m].tobytes()
            if not len(body): continue
            name = f'{bx}_{bz}'; names.append(name); data = struct.pack('<12I', *head) + body; sizes.append(len(data))
            open(f'{OUT}/city/{name}.bin', 'wb').write(data)
    say(len(names), 'blocks', round(sum(sizes) / 1e6, 1), 'MB, middle/largest KB', int(np.median(sizes) / 1e3), max(sizes) // 1000, 'roads', nroad)
    # far view: only the largest, in the same cell order
    cut = np.sort(imp)[-FAR_BUILDINGS]; m = imp >= cut; far = np.column_stack((np.round(x[m]).astype('<i2').view(np.uint8).reshape(-1, 2), np.round(z[m]).astype('<i2').view(np.uint8).reshape(-1, 2), q_size(w[m]), q_size(d[m]), q_ang(an[m]), q_high(h[m])))
    rd = main_roads(CITY, WORK)[0]
    G = 200; nx, nz = (X1 - X0) // G, (Z1 - Z0) // G; cov = np.zeros((nz, nx)); np.add.at(cov, (np.clip(((z - Z0) / G).astype(int), 0, nz - 1), np.clip(((x - X0) / G).astype(int), 0, nx - 1)), w * d); cov = np.clip(cov / (G * G) * 2.2, 0, 1)
    open(f'{OUT}/far.bin', 'wb').write(far.tobytes()); open(f'{OUT}/roads.bin', 'wb').write(rd.tobytes())
    base = json.dumps(dict(blocks=names, density=dict(x0=X0, z0=Z0, size=G, nx=nx, nz=nz, d=base64.b64encode((cov * 255).astype(np.uint8).tobytes()).decode())), separators=(',', ':')); open(f'{OUT}/base.json', 'w').write(base)
    say('far view', m.sum(), 'buildings, main road numbers', len(rd), 'file KB', os.path.getsize(f'{OUT}/base.json') // 1000)

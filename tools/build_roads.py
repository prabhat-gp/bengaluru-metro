"""Main roads of the whole district for the wide views -> "roads" in base.js.

  python build_roads.py WORK OUT        (after build_city.py, or alone to change only the roads)

WORK: ov/wide.parquet, osm/district.json (see README.md). Points are kept in steps of 2 m, so that the far south still fits in 16 bits.
"""
import base64, json, sys
import numpy as np, shapely, pyarrow.dataset as ds, pyarrow.compute as pc

CLASS = {'motorway': 0, 'trunk': 1, 'primary': 2, 'secondary': 3}
CITY = shapely.box(-16000, -12000, 20000, 20000)      # the part with buildings: finer lines there
ODD = [(3390, 26660, 1900)]                            # x, z, radius: an interchange of the unfinished outer ring road, mapped as four crossing curves
to_m = lambda c: np.column_stack(((c[:, 0] - 77.5929) * 108480, -(c[:, 1] - 12.9757) * 110640))


def main_roads(work):
    D = shapely.make_valid(shapely.polygons(to_m(np.array(json.load(open(f'{work}/osm/district.json')))))); shapely.prepare(D)
    t = ds.dataset(f'{work}/ov/wide.parquet').to_table(columns=['class', 'subclass', 'geometry'], filter=(pc.field('subtype') == 'road') & pc.field('class').isin(list(CLASS)))
    g = shapely.transform(shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False)), to_m); cl = np.array([CLASS[c] for c in t['class'].to_pylist()]); slip = np.array([c == 'link' for c in t['subclass'].to_pylist()]); out = []
    for c in range(4):
        q = g[cl == c]; main = g[(cl == c) & ~slip]      # slip roads only inside the city: from high up they are just odd shapes
        for part, tol, short in ((shapely.intersection(q, shapely.intersection(D, CITY)), 7, 25), (shapely.intersection(main, shapely.difference(D, CITY)), 18, 160)):
            l = shapely.get_parts(part); l = l[(shapely.get_type_id(l) == 1) & ~shapely.is_empty(l)]
            l = shapely.get_parts(shapely.line_merge(shapely.multilinestrings(l))); l = l[shapely.length(l) > short]
            for s, t in zip(l, shapely.simplify(l, tol)):
                if not any(shapely.within(s, shapely.Point(x, z).buffer(r)) for x, z, r in ODD): out.append((c, s, np.round(shapely.get_coordinates(t) / 2).astype(int).tolist()))
    # a main road that touches no other main road is a stray piece of map: leave it out
    L = np.array([s for _, s, _ in out]); tree = shapely.STRtree(L); lone = []
    for k, s in enumerate(L):
        ends = shapely.points([s.coords[0], s.coords[-1]]); touch = any(i != k for e in ends for i in tree.query(e, predicate='dwithin', distance=45).tolist())
        if not touch: lone.append(k)
    keep = [k for k in range(len(out)) if k not in set(lone)]; stubs = 0
    # outside the city, short main roads that end in the open look like mistakes from above: leave them out too, unless the edge of the district cut them
    edge = shapely.boundary(D); shapely.prepare(edge); core = shapely.box(-15900, -11900, 19900, 19900)
    while True:
        M = L[keep]; tree = shapely.STRtree(M); drop = []
        for n, s in enumerate(M):
            if shapely.length(s) > 3500 or shapely.intersects(core, s): continue
            for e in shapely.points([s.coords[0], s.coords[-1]]):
                if shapely.distance(edge, e) > 80 and not any(i != n for i in tree.query(e, predicate='dwithin', distance=45).tolist()): drop.append(n); break
        if not drop: break
        stubs += len(drop); keep = [k for n, k in enumerate(keep) if n not in set(drop)]
    out = [(out[k][0], out[k][2]) for k in keep]; print('stray pieces left out', len(lone), 'dead ends left out', stubs)
    v = []
    for c, p in out: v += [c, len(p)] + [x for q in p for x in q]
    return np.array(v, '<i2'), len(out)


if __name__ == '__main__':
    work, dst = sys.argv[1], sys.argv[2] + '/base.js'; src = open(dst).read(); i = src.index('{'); B = json.loads(src[i:]); a, n = main_roads(work); was = len(B['roads'])
    B['roads'] = base64.b64encode(a.tobytes()).decode(); open(dst, 'w').write(src[:i] + json.dumps(B, separators=(',', ':'))); print(n, 'roads', len(a), 'numbers, KB before/after', was // 1000, len(B['roads']) // 1000)

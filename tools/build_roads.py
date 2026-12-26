"""Main roads of the whole district for the wide views -> roads.bin.

  python tools/build_roads.py CITY WORK        (build_city.py does this too)

WORK: ov/segment.parquet (see README.md). Points are kept in steps of 2 m, so that the far south still fits in 16 bits.
"""
import sys
import numpy as np, shapely, pyarrow.dataset as ds, pyarrow.compute as pc
from city import read_city

CLASS = {'motorway': 0, 'trunk': 1, 'primary': 2, 'secondary': 3}
ODD = {'bangalore': [(3390, 26660, 1900)]}             # x, z, radius: an interchange of the unfinished outer ring road, mapped as four crossing curves


def main_roads(city, work):
    to_m = lambda c: np.column_stack(city.to_metres(c[:, 1], c[:, 0]))
    CITY = shapely.box(city.west, city.north, city.east, city.south)      # the part with buildings: finer lines there
    D = shapely.box(city.west - 20000, city.north - 20000, city.east + 20000, city.south + 20000); shapely.prepare(D)
    t = ds.dataset(f'{work}/ov/segment.parquet').to_table(columns=['class', 'subclass', 'geometry'], filter=(pc.field('subtype') == 'road') & pc.field('class').isin(list(CLASS)))
    g = shapely.transform(shapely.from_wkb(t['geometry'].to_numpy(zero_copy_only=False)), to_m); cl = np.array([CLASS[c] for c in t['class'].to_pylist()]); slip = np.array([c == 'link' for c in t['subclass'].to_pylist()]); out = []
    for c in range(4):
        q = g[cl == c]; main = g[(cl == c) & ~slip]      # slip roads only inside the city: from high up they are just odd shapes
        for part, tol, short in ((shapely.intersection(q, shapely.intersection(D, CITY)), 7, 25), (shapely.intersection(main, shapely.difference(D, CITY)), 18, 160)):
            l = shapely.get_parts(part); l = l[(shapely.get_type_id(l) == 1) & ~shapely.is_empty(l)]
            l = shapely.get_parts(shapely.line_merge(shapely.multilinestrings(l))); l = l[shapely.length(l) > short]
            for s, t in zip(l, shapely.simplify(l, tol)):
                if not any(shapely.within(s, shapely.Point(x, z).buffer(r)) for x, z, r in ODD.get(city.id, [])): out.append((c, s, np.round(shapely.get_coordinates(t) / 2).astype(int).tolist()))
    # a main road that touches no other main road is a stray piece of map: leave it out
    L = np.array([s for _, s, _ in out]); tree = shapely.STRtree(L); lone = []
    for k, s in enumerate(L):
        ends = shapely.points([s.coords[0], s.coords[-1]]); touch = any(i != k for e in ends for i in tree.query(e, predicate='dwithin', distance=45).tolist())
        if not touch: lone.append(k)
    keep = [k for k in range(len(out)) if k not in set(lone)]; stubs = 0
    # outside the city, short main roads that end in the open look like mistakes from above: leave them out too, unless the edge of the district cut them
    edge = shapely.boundary(D); shapely.prepare(edge); core = shapely.buffer(CITY, -100)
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
    city = read_city(sys.argv[1]); a, n = main_roads(city, sys.argv[2]); (city.data / 'roads.bin').write_bytes(a.tobytes()); print(n, 'roads', len(a) * 2 // 1000, 'KB')

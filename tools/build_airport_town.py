"""What stands around an airport outside the squares of the city: its streets, houses, trees, lawns and parked cars.

  python tools/build_airport_town.py CITY WORK        (after build_city.py and build_airport.py)

WORK holds air_roads.json and air_areas.json (OpenStreetMap, see README.md) and airport_raw.json, a copy of what build_airport.py wrote.
cities/CITY/build.json says which squares: "airport": { "blocks": [west, east, north, south], "own": [the numbers on the map of the buildings
with a model of their own], "open": [outlines without houses], "forest": [outlines of [x, z] with trees close together], "paving": [outlines], "aprons": [outlines, more of them],
"bare": [outlines of open ground], "clear": [outlines without trees and parked cars], "palms": [lines] }

Adds the blocks to public/data/CITY/city and to base.json, and writes airport.json again: with "grounds", "areas" and "parked".
"""

import json
import struct
import sys

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon

from build_city import CITY, ROAD, WORK, q_ang, q_high, q_size, split

BLOCK, CELL = 2000, 1000
HALF = (9, 9, 8.6, 7.6, 6.6, 3.4, 2.5)  # metres: half the width of each class of street
KINDS = {'round': 0, 'umbrella': 1, 'tall': 2, 'palm': 3, 'red': 4, 'pink': 5, 'bush': 6}
OWN = json.loads((CITY.folder / 'build.json').read_text(encoding='utf-8'))['airport']
WEST, EAST, NORTH, SOUTH = OWN['blocks']
frame = shapely.box(WEST * BLOCK, NORTH * BLOCK, EAST * BLOCK, SOUTH * BLOCK)
rng = np.random.default_rng(7)

load = lambda name: json.loads(open(f'{WORK}/{name}.json', encoding='utf-8').read())  # noqa: E731
metres = lambda line: [tuple(map(float, CITY.to_metres(p['lat'], p['lon']))) for p in line]  # noqa: E731
flat = lambda points: [round(float(v), 1) for p in points for v in p]  # noqa: E731
pairs = lambda numbers: list(zip(numbers[::2], numbers[1::2], strict=True))  # noqa: E731

streets, places, airport = load('air_roads')['elements'], load('air_areas')['elements'], load('airport_raw')


def shapes_of(way):
    lines = [metres(way['geometry'])] if 'geometry' in way else [metres(m['geometry']) for m in way.get('members', []) if m['role'] == 'outer']
    return [s if s.is_valid else s.buffer(0) for s in (Polygon(line) for line in lines if len(line) > 3) if s.area > 0]


def every(test):
    return [shape for way in places if test(way['tags']) for shape in shapes_of(way) if shape.geom_type == 'Polygon']


def pieces(shape, smallest=60):
    return [p for p in shapely.get_parts(shape) if p.geom_type == 'Polygon' and p.area > smallest]


def without_holes(shape):
    """The painted ground is drawn from outlines only: an area with a hole is cut in two through it"""
    if not shape.interiors:
        return [shape]
    middle, (west, north, east, south) = Polygon(shape.interiors[0]).centroid, shape.bounds
    halves = shapely.box(west, north, middle.x, south), shapely.box(middle.x, north, east, south)
    return [q for half in halves for p in pieces(shape.intersection(half)) for q in without_holes(p)]


fence = shapely.union_all(every(lambda t: t.get('aeroway') == 'aerodrome'))
aprons = shapely.union_all(every(lambda t: t.get('aeroway') == 'apron') + [Polygon(p) for p in OWN['aprons']])
own = {way['id']: shapes_of(way) for way in places if way['id'] in OWN['own']}
models = shapely.union_all([s for shapes in own.values() for s in shapes])
forest = shapely.union_all([Polygon(p) for p in OWN['forest']])
strips = [LineString(pairs(p)).buffer(75) for p in airport['runways']] + [LineString(pairs(p)).buffer(w / 2 + 12) for w, *p in airport['taxiways']]
runways = shapely.union_all(strips)

# streets
cells, ways = {}, []
for way in streets:
    t = way['tags']
    kind = ROAD.get(t['highway'].replace('_link', ''))
    line = LineString(metres(way['geometry'])).simplify(0.7)
    if kind is None or 'tunnel' in t or line.length < 12 or (kind == 6 and t.get('service') == 'parking_aisle'):
        continue
    points = np.array(line.coords)[:: -1 if t.get('oneway') == '-1' else 1]
    steps = np.maximum(1, np.ceil(np.hypot(*np.diff(points, axis=0).T) / 110)).astype(int)
    fine = [points[0]]
    for a, b, k in zip(points[:-1], points[1:], steps, strict=True):
        fine.extend(a + (b - a) * n / k for n in range(1, k + 1))
    fine = np.array(fine)
    ways.append((kind, line))
    square = np.floor((fine[:-1] + fine[1:]) / 2 / CELL).astype(int)
    start = 0
    for i in range(1, len(square) + 1):
        if i == len(square) or (square[i] != square[start]).any() or i - start > 200:
            cells.setdefault(tuple(square[start].tolist()), []).append((kind, t.get('oneway') in ('yes', '-1'), fine[start : i + 1]))
            start = i
paved = shapely.union_all([line.buffer(HALF[kind]) for kind, line in ways])

# houses: those of OpenStreetMap, and the large halls that only the other map has
houses = []
for way in places:
    t = way['tags']
    if 'building' not in t or t['building'] == 'roof' or way['id'] in OWN['own']:
        continue
    for s in shapes_of(way):
        usual = {'hotel': 24, 'office': 17, 'apartments': 32}.get(t['building'], 12 if s.area > 6000 else 8.5 if s.area > 350 else 4.2)
        height = float(t['height']) if t.get('height', '').replace('.', '').isdigit() else float(t.get('building:levels', 0)) * 3.6 or usual
        houses.append((s, height))
known = shapely.union_all([s for s, _ in houses] + [models])
others = []
for height, *numbers in airport['halls']:
    hall = Polygon(pairs(numbers)).buffer(0)
    if height > 20 or hall.intersects(models.buffer(-1)):
        continue
    if frame.contains(hall.centroid):
        if hall.intersection(known).area < 0.2 * hall.area:
            houses.append((hall, height))
    else:
        others.append([height, *numbers])
clear = shapely.union_all([Polygon(p) for p in OWN['open']])
houses = [(s, height) for s, height in houses if not clear.contains(s.centroid)]
boxes = []
for shape, height in houses:
    c = np.array(shape.minimum_rotated_rectangle.exterior.coords)
    e, q = c[1] - c[0], c[2] - c[1]
    angle, (w, d) = np.arctan2(e[1], e[0]), (np.hypot(*e), np.hypot(*q))
    if min(w, d) < 2.5:
        continue
    middle = (c[0] + c[2]) / 2
    if shape.area > 350 and shape.area / (w * d) < 0.86:
        boxes += [(x, z, a, b, angle, height) for x, z, a, b, _ in split(shape, angle)]
    else:
        boxes.append((*middle, w, d, angle, height))

# trees
taken = shapely.union_all([paved, aprons, runways, models] + [s.buffer(2) for s, _ in houses])
gardens = shapely.union_all(every(lambda t: t.get('leisure') in ('park', 'garden') or t.get('landuse') in ('orchard', 'grass') or t.get('natural') in ('wood', 'scrub')))
parking = shapely.union_all(every(lambda t: t.get('amenity') == 'parking'))
ponds = shapely.union_all(every(lambda t: t.get('natural') == 'water' or t.get('landuse') in ('basin', 'reservoir')))
taken = taken.union(ponds).difference(forest)
bare = shapely.union_all([Polygon(p) for p in OWN.get('bare', [])])
keep_out = shapely.union_all([Polygon(p) for p in OWN.get('clear', [])] + [bare])
shapely.prepare(taken)
trees = []


def scatter(area, gap, share, kinds, sizes, isTaken=taken):
    if area.is_empty:
        return
    west, north, east, south = area.bounds
    x, z = (v.ravel() for v in np.meshgrid(np.arange(west, east, gap), np.arange(north, south, gap)))
    x, z = x + rng.uniform(-gap / 2, gap / 2, len(x)), z + rng.uniform(-gap / 2, gap / 2, len(z))
    clump = 0.5 + 0.5 * np.sin(x * 0.021 + 1.3 * np.sin(z * 0.017)) * np.cos(z * 0.026 + np.sin(x * 0.013))
    chosen = rng.random(len(x)) < share * (0.35 + 1.1 * clump)
    p = shapely.points(x[chosen], z[chosen])
    p = p[shapely.contains(area, p) & ~shapely.intersects(isTaken, p)]
    for x, z in shapely.get_coordinates(p):
        trees.append((x, z, KINDS[rng.choice(kinds)], rng.uniform(*sizes)))


nothing = Point(1e7, 1e7)
shapely.prepare(forest)
scatter(forest, 5.6, 1.1, ['round', 'tall', 'umbrella', 'palm', 'palm', 'round'], (7, 14), nothing)
scatter(forest, 4.4, 0.7, ['bush', 'bush', 'pink'], (3, 5.5), nothing)
near = gardens.intersection(fence.buffer(200)).difference(parking)
scatter(near, 11, 0.4, ['round', 'palm', 'round', 'tall', 'umbrella', 'bush', 'round', 'palm', 'bush', 'pink'], (5, 11))
scatter(fence.difference(gardens).difference(parking), 30, 0.3, ['round', 'bush', 'tall', 'umbrella'], (5, 11))
scatter(frame.difference(fence), 40, 0.42, ['round', 'round', 'umbrella', 'tall', 'palm', 'bush'], (6, 14))
scatter(parking, 17, 0.35, ['round', 'round', 'round', 'pink'], (4.5, 6.5))
rows = [LineString(metres(w['geometry'])) for w in places if w['tags'].get('natural') == 'tree_row']
sides = [side for kind, line in ways if 1 <= kind <= 4 for by in (-1, 1) for side in shapely.get_parts(line.offset_curve(by * (HALF[kind] + 2.6)))]
for lines, gap, kinds, sizes in ((rows, 9, ['palm', 'palm', 'round'], (7, 11)), (sides, 13, ['palm', 'palm', 'palm', 'round', 'palm', 'round', 'palm', 'palm', 'tall', 'red'], (8, 12)), (sides, 7, ['pink', 'bush'], (3, 3.6))):
    for line in lines:
        for along in np.arange(gap / 2, line.length, gap):
            p = line.interpolate(along)
            if not taken.contains(p) and (kinds[0] != 'pink' or fence.contains(p)):
                trees.append((p.x, p.y, KINDS[rng.choice(kinds)], rng.uniform(*sizes)))
trees = [tree for tree in trees if not keep_out.contains(Point(tree[:2]))]
for line in map(LineString, OWN.get('palms', [])):
    trees += [(*line.interpolate(at).coords[0], KINDS['palm'], rng.uniform(10, 14)) for at in np.arange(3, line.length, 8.5)]
trees = np.array(trees)[rng.permutation(len(trees))]

# the blocks, as build_city.py writes them
boxes = np.array(boxes)
boxes = boxes[np.argsort(-boxes[:, 2] * boxes[:, 3] * (boxes[:, 5] + 6))]
names, size = [], 0
for bx in range(WEST, EAST):
    for bz in range(NORTH, SOUTH):
        head, body = [], b''
        for j in (0, 1):
            for i in (0, 1):
                ox, oz = (bx * 2 + i) * CELL, (bz * 2 + j) * CELL
                inside = lambda list: list[(np.floor(list[:, 0] / CELL) * CELL == ox) & (np.floor(list[:, 1] / CELL) * CELL == oz)]  # noqa: B023, E731
                x, z, w, d, angle, height = inside(boxes).T
                fx, fz = (np.clip(np.round(v * 4), 0, 4095).astype(int) for v in (x - ox, z - oz))
                record = np.column_stack((fx & 255, fx >> 8 | (fz & 15) << 4, fz >> 4, q_size(w), q_size(d), q_ang(angle), q_high(height))).astype(np.uint8)
                roads = b''
                for kind, is_one_way, line in cells.get((bx * 2 + i, bz * 2 + j), []):
                    at = np.round(line - (ox, oz)).astype(int)
                    step = np.diff(at, axis=0)
                    if np.abs(step).max() < 128 and at[0].min() > -300:
                        roads += struct.pack('<BBhh', kind | (128 if is_one_way else 0), len(at), *at[0].tolist()) + step.astype(np.int8).tobytes()
                x, z, kind, tall = inside(trees).T
                wood = np.column_stack((np.floor((x - ox) * 0.256), np.floor((z - oz) * 0.256), kind * 32 + np.clip((tall - 3) / 0.57, 0, 31).astype(int))).astype(np.uint8)
                head += [len(record), len(roads), len(wood)]
                body += record.tobytes() + roads + wood.tobytes()
        names.append(f'{bx}_{bz}')
        size += len(body)
        (CITY.data / f'city/{bx}_{bz}.bin').write_bytes(struct.pack('<12I', *head) + body)
base = json.loads((CITY.data / 'base.json').read_text(encoding='utf-8'))
base['blocks'] += [name for name in names if name not in base['blocks']]
(CITY.data / 'base.json').write_text(json.dumps(base, separators=(',', ':')))

# the painted ground
ROUGH, MOWN = 3, 4  # numbered as in airfield.frag.glsl
grounds = [[ROUGH, *flat(p.simplify(2).exterior.coords[:-1])] for p in pieces(fence)]
grass = every(lambda t: t.get('landuse') == 'grass')
grounds += [[MOWN, *flat(q.simplify(0.8).exterior.coords[:-1])] for p in grass if frame.intersects(p) for q in without_holes(p)]
areas = []


def paint(kind, shape, has_kerb=False, smallest=120):
    for piece in pieces(shape, smallest):
        for p in without_holes(piece):
            areas.append({'kind': kind, 'points': [[round(x, 1), round(z, 1)] for x, z in p.simplify(0.6).exterior.coords[:-1]], **({'hasKerb': True} if has_kerb else {})})


for outline in OWN['paving']:
    paint('paving', Polygon(outline))
paint('asphalt', parking.intersection(fence).difference(keep_out).simplify(0.5))
paint('earth', bare)
lawns = shapely.union_all(every(lambda t: t.get('leisure') in ('park', 'garden'))).intersection(fence).difference(paved).difference(forest)
paint('lawn', lawns, True)
paint('water', ponds.intersection(frame).simplify(1.5))

# cars on both sides of the lanes of the car parks
parked, stood = [], []
for way in streets:
    if way['tags'].get('service') != 'parking_aisle':
        continue
    line = LineString(metres(way['geometry']))
    if not parking.buffer(4).intersects(line):
        continue
    for along in np.arange(4, line.length - 4, 2.8):
        p, q = line.interpolate(along), line.interpolate(along + 0.5)
        dx, dz = (q.x - p.x) * 2, (q.y - p.y) * 2
        for side in (-1, 1):
            x, z = p.x - dz * side * 5.7, p.y + dx * side * 5.7
            if rng.random() < 0.62 and parking.contains(Point(x, z)) and not keep_out.contains(Point(x, z)) and not any(abs(x - a) + abs(z - b) < 3.6 for a, b in stood[-160:]):
                stood.append((x, z))
                parked += [round(x, 1), round(z, 1), round(float(np.arctan2(dx * side, -dz * side) + (np.pi if rng.random() < 0.3 else 0)), 2)]

terminals = [s for shapes in own.values() for s in shapes if s.area > 20000]
close = shapely.union_all(terminals).buffer(130)
stands = [v for x, z, a in zip(*[iter(airport['stands'])] * 3, strict=True) if not close.contains(Point(x, z)) for v in (x, z, a)]
rest = [flat(q.simplify(1).exterior.coords[:-1]) for p in pieces(aprons, 900) for q in without_holes(p)]
airport |= {'aprons': rest, 'stands': stands, 'halls': others, 'grounds': grounds, 'areas': areas, 'parked': parked}
path = CITY.data / 'airport.json'
path.write_text(json.dumps(airport, separators=(',', ':')))
print(len(names), 'blocks', size // 1000, 'KB,', len(boxes), 'houses,', len(trees), 'trees,', len(ways), 'streets;', path.name, {k: len(v) for k, v in airport.items()}, path.stat().st_size // 1000, 'KB')

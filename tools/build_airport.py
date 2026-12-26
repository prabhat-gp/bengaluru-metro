"""Airports: runways, taxiways, aprons and places where planes stand -> public/data/CITY/airport.json, from Overture (OpenStreetMap).

  python tools/build_airport.py CITY INFRASTRUCTURE.parquet BUILDINGS.parquet
"""

import json
import sys
from itertools import islice

import numpy as np
import pyarrow.parquet as pq
import shapely
from shapely.geometry import LineString, Point, Polygon

from city import read_city

LONG = 1700  # metres: runways for airliners
WIDTHS = {'runway': 45, 'taxiway': 20, 'taxilane': 16, 'stopway': 45}
PLANE = (40, 38)  # length and width that a plane needs
city = read_city(sys.argv[1])


def read(path, columns, **how):
    table = pq.read_table(path, columns=['geometry', *columns], **how)
    shapes = shapely.transform(
        shapely.from_wkb(table['geometry'].to_numpy(zero_copy_only=False)),
        lambda p: np.column_stack(city.to_metres(p[:, 1], p[:, 0])),
    )
    return [(shape, *[table[c][i].as_py() for c in columns]) for i, shape in enumerate(shapes)]


found = read(sys.argv[2], ['class'], filters=[('class', 'in', [*WIDTHS, 'apron'])])
pieces = [s for s, kind in found if kind in ('runway', 'stopway') and s.geom_type == 'LineString']


def ends_of(line):
    return np.array(line.coords[0]), np.array(line.coords[-1])


def joined(a, b):
    """Both as one straight line, when they touch and lie in one direction"""
    corners = [*ends_of(a), *ends_of(b)]
    if min(np.hypot(*(p - q)) for p in ends_of(a) for q in ends_of(b)) > 25:
        return None
    ahead = [(q - p) / np.hypot(*(q - p)) for p, q in (ends_of(a), ends_of(b))]
    if abs(ahead[0] @ ahead[1]) < 0.998:
        return None
    along = [p @ ahead[0] for p in corners]
    return LineString([corners[int(np.argmin(along))], corners[int(np.argmax(along))]])


pieces.sort(key=lambda line: -line.length)
i = 0
while i < len(pieces):
    for other in pieces[i + 1 :]:
        if line := joined(pieces[i], other):
            pieces[i] = line
            pieces.remove(other)
            break
    else:
        i += 1
long = [LineString([line.coords[0], line.coords[-1]]) for line in pieces if line.length > LONG]
field = shapely.union_all([line.buffer(2300) for line in long])

strips = [('runway', WIDTHS['runway'], line) for line in long]
strips += [('taxiway', WIDTHS[kind], s.simplify(0.7)) for s, kind in found if kind.startswith('taxi') and s.geom_type == 'LineString' and s.within(field)]
aprons = [s.simplify(1) for s, kind in found if kind == 'apron' and s.geom_type == 'Polygon' and s.within(field)]
apron = shapely.union_all(aprons)

halls = [
    (s, (names or {}).get('primary') or '', height)
    for s, names, height in read(sys.argv[3], ['names', 'height'])
    if s.geom_type == 'Polygon' and s.area > 350 and s.intersects(field)
]
# what computers saw as a house on a satellite picture of a runway
paved = shapely.union_all([line.buffer(WIDTHS[kind] / 2 + (25 if kind == 'runway' else 0)) for kind, _, line in strips])
halls = [h for h in halls if h[1] or not h[0].intersects(paved)]
lanes = shapely.union_all([line for kind, _, line in strips if kind == 'taxiway'])
near = shapely.STRtree([s for s, *_ in halls])


terminals = [hall for hall, name, _ in halls if 'erminal' in name and not any(w in name for w in ('argo', 'Bus', 'Metro')) and hall.area > 8000]
for hall in terminals:
    around = hall.buffer(105, join_style='mitre')
    if around.intersection(apron).area < 0.4 * around.area:  # the map has none here
        aprons.append(around.simplify(4))
apron = shapely.union_all(aprons)


def stands():
    """Planes with the nose to the large halls next to an apron"""
    taken, runs = [], shapely.union_all([line.buffer(90) for line in long])
    for hall, name, _ in sorted(halls, key=lambda h: -h[0].area):
        if hall.area < 8000 or min(hall.distance(apron), hall.distance(lanes) - 90) > 30 or 'argo' in name or not any(hall.distance(t) < 900 for t in terminals):
            continue
        ring = hall.simplify(3).exterior
        middle_of_step = 0
        while middle_of_step < ring.length:
            p, q = ring.interpolate(middle_of_step), ring.interpolate(middle_of_step + 1)
            dx, dz = q.x - p.x, q.y - p.y
            step = 6
            for side in (1, -1):
                out = np.array([dz, -dx]) * side
                if hall.contains(Point(p.x + out[0] * 4, p.y + out[1] * 4)):
                    continue
                length, width = PLANE
                middle_of_wall = np.array([p.x, p.y])
                nose, tail = np.array([p.x, p.y]) + out * 9, np.array([p.x, p.y]) + out * (9 + length)
                place = LineString([nose, tail]).buffer(width / 2, cap_style='flat')
                if (place.intersection(apron).area > 0.4 * place.area or LineString([middle_of_wall, tail + out * 45]).intersects(lanes)) and not place.intersects(runs) and not any(place.intersects(o) for o in taken):
                    if not any(place.intersects(halls[k][0]) for k in near.query(place)):
                        taken.append(place)
                        middle = (nose + tail) / 2
                        yield [round(float(middle[0]), 1), round(float(middle[1]), 1), round(float(np.arctan2(-out[1], -out[0])), 3)]
                        step = 44
            middle_of_step += step


flat = lambda points: [round(float(v), 1) for p in points for v in p]  # noqa: E731
airport = {
    'runways': [flat(line.coords) for line in long],
    'taxiways': [[width, *flat(line.coords)] for kind, width, line in strips if kind == 'taxiway'],
    'aprons': [flat(s.exterior.coords[:-1]) for s in aprons if s.area > 900],
    'stands': [v for plane in islice(stands(), 130) for v in plane],
    # terminals, and the others only where the houses of the city do not reach
    'halls': [
        [round(height or (24 if s in terminals else 13 if s.area > 6000 else 8)), *flat(Polygon(s.exterior).simplify(1.5).exterior.coords[:-1])]
        for s, _, height in halls
        if s in terminals or not city.contains(s.centroid.x, s.centroid.y)
    ],
}
path = city.data / 'airport.json'
path.write_text(json.dumps(airport, separators=(',', ':')))
print(city.id, {k: len(v) for k, v in airport.items()}, path.stat().st_size // 1000, 'KB', airport['runways'])

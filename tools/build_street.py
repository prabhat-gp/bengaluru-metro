"""Real traffic signals and bus stops -> public/data/CITY/street.json, from Overture's infrastructure (OpenStreetMap).

  python tools/build_street.py CITY WORK/ov/infrastructure.parquet
"""

import json
import sys
from pathlib import Path

import pyarrow.parquet as pq
import shapely

from city import read_city

city = read_city(sys.argv[1])
table = pq.read_table(sys.argv[2], columns=['class', 'geometry', 'names'], filters=[('class', 'in', ['traffic_signals', 'bus_stop'])])
points = shapely.centroid(shapely.from_wkb(table['geometry'].to_numpy(zero_copy_only=False)))
x, z = city.to_metres(shapely.get_y(points), shapely.get_x(points))
found = {'traffic_signals': [], 'bus_stop': []}
for kind, px, pz in zip(table['class'].to_pylist(), x, z):
    if city.contains(px, pz):
        found[kind].append((round(px), round(pz)))


def apart(places, metres):
    """Leaves out those that stand very close to one before."""
    kept, taken = [], set()
    for a, b in sorted(set(places)):
        i, j = a // metres, b // metres
        if any((i + p, j + q) in taken for p in (0, -1) for q in (-1, 0, 1)):
            continue
        taken.add((i, j))
        kept.append((a, b))
    return kept


street = {
    'signals': [v for p in found['traffic_signals'] for v in p],
    'stops': [v for p in apart(found['bus_stop'], 12) for v in p],
}
path = Path(__file__).parent.parent / 'public/data' / city.id / 'street.json'
path.write_text(json.dumps(street, separators=(',', ':')))
print(city.id, len(street['signals']) // 2, 'signals', len(street['stops']) // 2, 'bus stops', path.stat().st_size // 1000, 'KB')

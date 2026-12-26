"""The highest towers with their real outlines -> cities/CITY/towers.json: [name, metres, x, z, [x, z, x, z, …] around that]

  python tools/build_towers.py CITY WORK LEAST [names to leave out, with | between them]

The small boxes the city is made of end at 200 metres and have four corners. These towers are drawn on their own.
"""

import sys
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
import shapely

from city import read_city
from common import write_json

city, work, least = read_city(sys.argv[1]), Path(sys.argv[2]), float(sys.argv[3])
wrong = sys.argv[4].split('|') if len(sys.argv) > 4 else []
table = pq.read_table(work / 'ov/building.parquet', columns=['names', 'height', 'num_floors', 'geometry'])
known = np.array([height or (floors or 0) * 3.6 for height, floors in zip(table['height'].to_pylist(), table['num_floors'].to_pylist())])
rows = []
for i in np.argsort(-known, kind='stable'):
    if known[i] < least:
        break
    shape = shapely.transform(shapely.from_wkb(table['geometry'][int(i)].as_py()), lambda c: np.column_stack(city.to_metres(c[:, 1], c[:, 0])))
    name = (table['names'][int(i)].as_py() or {}).get('primary') or ''
    x, z = shape.centroid.x, shape.centroid.y
    if name in wrong or not city.contains(x, z) or not 350 < shape.area < 6500 or any(abs(x - row[2]) + abs(z - row[3]) < 14 for row in rows):
        continue
    outline = shapely.get_coordinates(shapely.simplify(max(shapely.get_parts(shape), key=lambda part: part.area).exterior, 1.2))[:-1]
    rows.append([name, round(known[i]), round(x), round(z), [round(v, 1) for px, pz in outline for v in (px - x, pz - z)]])
write_json(city.folder / 'towers.json', rows)
print(len(rows), 'towers', [row[0] for row in rows if row[0]][:12])

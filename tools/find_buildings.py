"""The footprints around places, to model landmarks: python tools/find_buildings.py CITY WORK 'name,lat,lon,radius' …"""

import sys
from pathlib import Path

import numpy as np
import pyarrow.compute as pc
import pyarrow.dataset as ds
import shapely

from city import read_city

city, work = read_city(sys.argv[1]), Path(sys.argv[2])
table = ds.dataset(work / 'ov/building.parquet')
for spot in sys.argv[3:]:
    name, lat, lon, radius = spot.split(',')
    lat, lon, radius = float(lat), float(lon), float(radius)
    dx, dz = radius / city.metresPerLon, radius / city.metresPerLat
    box = [pc.field('bbox', side) for side in ('xmin', 'xmax', 'ymin', 'ymax')]
    near = table.to_table(columns=['geometry', 'names', 'height', 'num_floors'], filter=(box[1] > lon - dx) & (box[0] < lon + dx) & (box[3] > lat - dz) & (box[2] < lat + dz))
    shapes = shapely.transform(shapely.from_wkb(near['geometry'].to_numpy(zero_copy_only=False)), lambda c: np.column_stack(city.to_metres(c[:, 1], c[:, 0])))
    x, z = city.to_metres(lat, lon)
    print(f'== {name} at {x:.0f},{z:.0f}')
    rows = sorted(zip(shapes, near['names'].to_pylist(), near['height'].to_pylist(), near['num_floors'].to_pylist()), key=lambda row: -row[0].area)[:4]
    for shape, names, height, floors in rows:
        ring = shapely.get_coordinates(shapely.oriented_envelope(shape))
        a, b = ring[1] - ring[0], ring[2] - ring[1]
        wide, deep = np.hypot(*a), np.hypot(*b)
        angle = np.arctan2(a[1], a[0])
        if deep > wide:
            wide, deep, angle = deep, wide, np.arctan2(b[1], b[0])
        middle = ring[:4].mean(0)
        print(f'   {(names or {}).get("primary", "")!s:38} {middle[0]:.0f},{middle[1]:.0f}  {wide:.0f} x {deep:.0f}  angle {(angle + np.pi / 2) % np.pi - np.pi / 2:.2f}  fill {shape.area / max(1, wide * deep):.2f}  h {height} f {floors}')

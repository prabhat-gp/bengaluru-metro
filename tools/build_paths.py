"""Footpaths of parks and squares: paths.bin, in the format of map.bin (see map-format.js) but in steps of 25 cm. Kinds: 0 path, 1 steps

python tools/build_paths.py CITY WORK      needs WORK/ov/segment.parquet
"""

import numpy as np
import pyarrow.parquet as pq
import shapely

from build_city import OUT as DATA
from build_city import WORK, X0, X1, Z0, Z1, to_m

KINDS = {'footway': 0, 'path': 0, 'pedestrian': 0, 'cycleway': 0, 'steps': 1}


def number(value):
    out = bytearray()
    while value > 127:
        out.append(value & 127 | 128)
        value >>= 7
    out.append(value)
    return bytes(out)


step = lambda value: number(-2 * value - 1 if value < 0 else 2 * value)
body, count = b'', 0
file = pq.ParquetFile(f'{WORK}/ov/segment.parquet')
for group in range(file.num_row_groups):
    table = file.read_row_group(group, columns=['class', 'subclass', 'level_rules', 'geometry'])
    kinds, subclasses, levels = (table[name].to_pylist() for name in ('class', 'subclass', 'level_rules'))
    # pavements and crossings belong to the roads. Bridges and tunnels are not on the ground
    rows = [i for i, kind in enumerate(kinds) if kind in KINDS and subclasses[i] is None and not levels[i]]
    if not rows:
        continue
    lines = shapely.transform(shapely.from_wkb(table['geometry'].take(rows).to_numpy(zero_copy_only=False)), to_m)
    for i, line in zip(rows, shapely.simplify(lines, 0.3)):
        left, top, right, bottom = line.bounds
        if left < X0 or right > X1 or top < Z0 or bottom > Z1 or line.length < 4:
            continue
        points = np.round(np.asarray(line.coords)[:, :2] * 4).astype(int)
        steps = np.diff(points, axis=0, prepend=0)
        body += number(KINDS[kinds[i]]) + number(len(points)) + b''.join(step(int(v)) for v in steps.ravel())
        count += 1
open(f'{DATA}/paths.bin', 'wb').write(body)
print(count, 'paths', len(body) // 1000, 'KB')

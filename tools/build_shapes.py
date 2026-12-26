"""Real outlines for the houses that are not plain boxes: L, U and T shapes, courtyards' wings, round ones.

  python tools/build_shapes.py CITY WORK        (after build_city.py, once: it writes behind what is there)

Reads WORK/ov/building.parquet and the blocks public/data/CITY/city/X_Z.bin, and adds to each block, after what is there:
for each of its four squares: length in bytes (uint32), then
  one bit for each box of the square: it lies in a house with an outline, so from close by the outline is drawn instead
  the houses: middle in 1/64 m of the square (2 × uint16), height as in the boxes (uint8), number of corners (uint8), corners in decimetres
  from the middle (2 × int16 each), counter-clockwise seen from above
"""
import glob, os, struct, sys
import numpy as np, pyarrow.parquet as pq, shapely
from build_city import OUT as DATA, WORK, X0, X1, Z0, Z1, to_m

HEADER, BUILDING, TREE = 48, 7, 3
SMALLEST, FILLED, CORNERS = 70, .87, 28


def outlines():
    f = pq.ParquetFile(f'{WORK}/ov/building.parquet'); out = []
    for rg in range(f.num_row_groups):
        g = shapely.from_wkb(f.read_row_group(rg, columns=['geometry'])['geometry'].to_numpy(zero_copy_only=False))
        g = shapely.transform(g, to_m); g = g[shapely.get_type_id(g) == 3]; A = shapely.area(g); b = shapely.bounds(g)
        g = g[(A > SMALLEST) & (A < 90000) & (b[:, 0] > X0) & (b[:, 2] < X1) & (b[:, 1] > Z0) & (b[:, 3] < Z1)]
        g = g[shapely.area(g) / np.maximum(shapely.area(shapely.oriented_envelope(g)), 1) < FILLED]
        out.append(shapely.polygons(shapely.get_exterior_ring(g)))
    g = np.concatenate(out); s = shapely.simplify(g, .5); n = shapely.get_num_coordinates(s) - 1
    more = n > CORNERS; s[more] = shapely.simplify(g[more], 1.6); n = shapely.get_num_coordinates(s) - 1
    return s[(n >= 5) & (n <= 60) & shapely.is_valid(s)]


def main():
    shapes = outlines(); shapely.prepare(shapes); tree = shapely.STRtree(shapes); print(len(shapes), 'houses with an outline of their own')
    used = 0; added = 0
    for path in sorted(glob.glob(f'{DATA}/city/*_*.bin')):
        bx, bz = map(int, os.path.basename(path)[:-4].split('_')); raw = open(path, 'rb').read(); c = struct.unpack('<12I', raw[:HEADER]); at = HEADER; tail = b''; size = HEADER + sum(c[n * 3] * BUILDING + c[n * 3 + 1] + c[n * 3 + 2] * TREE for n in range(4)); raw = raw[:size]
        for n in range(4):
            i, j, count = bx * 2 + (n & 1), bz * 2 + (n >> 1), c[n * 3]; b = np.frombuffer(raw, np.uint8, count * BUILDING, at).reshape(-1, BUILDING).astype(int); at += count * BUILDING + c[n * 3 + 1] + c[n * 3 + 2] * TREE
            x, z = i * 1000 + (b[:, 0] | (b[:, 1] & 15) << 8) / 4, j * 1000 + (b[:, 1] >> 4 | b[:, 2] << 4) / 4
            box, shape = tree.query(shapely.points(x, z), predicate='within') if count else (np.zeros(0, int),) * 2
            inside = np.zeros(count, bool); body = b''
            for k in np.unique(shape):
                own = box[shape == k]; p = shapely.get_coordinates(shapes[k])[:-1]
                big = b[own, 3].astype(float) ** 2 * b[own, 4].astype(float) ** 2; h = int(b[own[np.argmax(big)], 6]); m = (p.min(0) + p.max(0)) / 2
                # most of the house has to be there as boxes: what was cleared away for the metro stays away
                if big.sum() * (160 / 65025) ** 2 < .45 * shapely.area(shapes[k]): continue
                q = np.round(((m - [i * 1000, j * 1000]) * 64)).astype(int)
                if (q < 0).any() or (q > 65535).any(): continue
                d = np.roll(p, -1, 0); turn = (p[:, 0] * d[:, 1] - d[:, 0] * p[:, 1]).sum(); p = p if turn < 0 else p[::-1]
                inside[own] = True; body += struct.pack('<HHBB', *q, h, len(p)) + np.round((p - m) * 10).astype('<i2').tobytes(); used += 1
            part = np.packbits(inside, bitorder='little').tobytes() + body; tail += struct.pack('<I', len(part)) + part
        open(path, 'wb').write(raw + tail); added += len(tail)
    print(used, 'drawn with their outline,', round(added / 1e6, 1), 'MB more')


if __name__ == '__main__': main()

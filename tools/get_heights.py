"""How high the buildings are, one number for every 90 m -> WORK/heights.npz

  python tools/get_heights.py CITY WORK

From World Settlement Footprint 3D by the German Aerospace Center (DLR), CC BY 4.0. The file covers the world, and only the
parts that show the city are fetched.
"""

import struct
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import imagecodecs
import numpy as np

from city import read_city

ADDRESS = 'https://download.geoservice.dlr.de/WSF3D/files/global/WSF3D_V02_BuildingHeight.tif'
KINDS = {1: 'B', 2: 'c', 3: 'H', 4: 'I', 6: 'b', 8: 'h', 9: 'i', 11: 'f', 12: 'd', 16: 'Q'}


def fetch(start, count):
    request = urllib.request.Request(ADDRESS, headers={'Range': f'bytes={start}-{start + count - 1}'})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(request, timeout=40) as answer:
                return answer.read()
        except OSError:
            if attempt == 3:
                raise
    return b''


class FarPicture:
    """The first picture of a TIFF on a server. Its long lists stay there: only the entries that are asked for are read."""

    def __init__(self):
        head = fetch(0, 1 << 16)
        self.order = '<' if head[:2] == b'II' else '>'
        self.is_big = struct.unpack(self.order + 'H', head[2:4])[0] == 43
        at = struct.unpack(self.order + 'Q', head[8:16])[0] if self.is_big else struct.unpack(self.order + 'I', head[4:8])[0]
        table = head[at:] if at + 6000 < len(head) else fetch(at, 1 << 16)
        count = struct.unpack(self.order + ('Q' if self.is_big else 'H'), table[: 8 if self.is_big else 2])[0]
        start, size = (8, 20) if self.is_big else (2, 12)
        self.tags = {}
        for i in range(count):
            entry = table[start + i * size :][:size]
            tag, kind = struct.unpack(self.order + 'HH', entry[:4])
            number = struct.unpack(self.order + ('Q' if self.is_big else 'I'), entry[4 : 12 if self.is_big else 8])[0]
            place = entry[12:] if self.is_big else entry[8:]
            long = struct.calcsize(KINDS.get(kind, 'B')) * number
            offset = None if long <= len(place) else struct.unpack(self.order + ('Q' if self.is_big else 'I'), place)[0]
            self.tags[tag] = (KINDS.get(kind, 'B'), number, offset, place)

    def value(self, tag, first=0, count=None):
        kind, number, offset, place = self.tags[tag]
        count = number if count is None else count
        size = struct.calcsize(kind)
        data = place[first * size :][: count * size] if offset is None else fetch(offset + first * size, count * size)
        return struct.unpack(f'{self.order}{count}{kind}', data)


def main():
    city, work = read_city(sys.argv[1]), Path(sys.argv[2])
    far = FarPicture()
    width, height = far.value(256)[0], far.value(257)[0]
    is_tiled = 324 in far.tags
    wide, tall = (far.value(322)[0], far.value(323)[0]) if is_tiled else (width, far.value(278)[0])
    step_x, step_y = far.value(33550)[:2]
    west, north = far.value(33922)[3:5]
    bits, packing, form = far.value(258)[0], far.value(259)[0], far.value(339)[0] if 339 in far.tags else 1
    predictor = far.value(317)[0] if 317 in far.tags else 1
    kind = np.dtype(far.order + {1: 'u', 2: 'i', 3: 'f'}[form] + str(bits // 8))
    (top, left), (bottom, right) = (
        city.to_degrees(city.west - 500, city.north - 500),
        city.to_degrees(city.east + 500, city.south + 500),
    )
    columns = range(int((left - west) / step_x), int((right - west) / step_x) + 1)
    rows = range(int((north - top) / step_y), int((north - bottom) / step_y) + 1)
    print(width, height, kind, 'packing', packing, 'parts of', wide, 'x', tall, 'needs', len(columns), 'x', len(rows))
    across = -(-width // wide)
    heights = np.zeros((len(rows), len(columns)), np.float32)
    first, last = columns[0] // wide, columns[-1] // wide

    def paste(j):
        offsets = far.value(324 if is_tiled else 273, j * across + first, last - first + 1)
        sizes = far.value(325 if is_tiled else 279, j * across + first, last - first + 1)
        for i, (offset, size) in enumerate(zip(offsets, sizes, strict=True), first):
            if not size:
                continue
            data = fetch(offset, size)
            data = {1: bytes, 5: imagecodecs.lzw_decode, 8: imagecodecs.zlib_decode, 32946: imagecodecs.zlib_decode}[packing](data)
            lines = len(data) // (wide * bits // 8)
            part = np.frombuffer(data, kind).reshape(lines, wide)
            if predictor == 2:
                part = np.cumsum(part, axis=1, dtype=kind)
            y, x = j * tall - rows[0], i * wide - columns[0]
            y0, x0 = max(0, y), max(0, x)
            piece = part[y0 - y : max(0, len(rows) - y), x0 - x : len(columns) - x]
            heights[y0 : y0 + piece.shape[0], x0 : x0 + piece.shape[1]] = piece

    with ThreadPoolExecutor(6) as pool:
        list(pool.map(paste, range(rows[0] // tall, rows[-1] // tall + 1)))
    heights[(heights < 0) | (heights > 60000)] = 0
    known = heights[heights > 0]
    print('known', len(known), 'values', np.percentile(known, [10, 50, 90, 99, 100]))
    np.savez_compressed(work / 'heights.npz', heights=heights, west=west + columns[0] * step_x, north=north - rows[0] * step_y, step=(step_x, step_y))


if __name__ == '__main__':
    main()

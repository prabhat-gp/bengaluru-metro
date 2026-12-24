"""Shared by the scripts: coordinates, simpler paths, and the formats of the data files."""

import json
import math
import re
import sys
import time
from pathlib import Path

DATA = Path(__file__).parent / 'data'  # collected or checked by hand

# Positions are metres to the east (x) and south (z) of this point in the middle of the city
LON, LAT = 77.5929, 12.9757
METRES_PER_LON, METRES_PER_LAT = 108480, 110640


def to_x(lon):
    return (lon - LON) * METRES_PER_LON


def to_z(lat):
    return -(lat - LAT) * METRES_PER_LAT


def to_metres(lat, lon):
    return to_x(float(lon)), to_z(float(lat))


def distance(a, b):
    return math.hypot(a[0] - b[0], a[1] - b[1])


def points_between(a, b, spacing):
    """Points on the way from a to b, both included."""
    count = max(1, int(distance(a, b) / spacing))
    return [(a[0] + (b[0] - a[0]) * i / count, a[1] + (b[1] - a[1]) * i / count) for i in range(count + 1)]


def simplify(path, tolerance):
    """Drops the points that hardly change a path (Douglas-Peucker)."""
    if len(path) < 3:
        return path
    a, b = path[0], path[-1]
    length = distance(a, b)

    def off_line(point):
        if length <= 1:
            return distance(point, a)
        return abs((b[0] - a[0]) * (a[1] - point[1]) - (a[0] - point[0]) * (b[1] - a[1])) / length

    away = [off_line(point) for point in path[1:-1]]
    farthest = max(range(len(away)), key=away.__getitem__)
    if away[farthest] <= tolerance:
        return [a, b]
    return simplify(path[: farthest + 2], tolerance)[:-1] + simplify(path[farthest + 1 :], tolerance)


def flat(points):
    """[(1.2, 3.4), (5, 6)] -> [1, 3, 5, 6]"""
    return [round(value) for point in points for value in point]


def only_letters(name):
    """To compare names: M.G. Road and MG ROAD are the same."""
    return re.sub('[^a-z0-9]', '', name.lower())


def read_json(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def write_json(path, value):
    Path(path).write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')


def folders(how_to_run, count):
    """The folders given on the command line."""
    if len(sys.argv) != count + 1:
        sys.exit(how_to_run)
    return [Path(argument) for argument in sys.argv[1:]]


def make_log():
    """A print that says how many seconds have passed."""
    start = time.time()

    def log(*words):
        print(f'{time.time() - start:5.1f}s', *words, flush=True)

    return log


class PathWriter(bytearray):
    """Paths in few bytes: 7 bits of a number in each byte, and the 8th bit says that more follow."""

    def put(self, value):
        while value > 127:
            self.append(value & 127 | 128)
            value >>= 7
        self.append(value)

    def put_steps(self, points, start=(0, 0)):
        """Each point as the step from the one before, with the sign in the lowest bit."""
        x, z = start
        for point in points:
            for step in (point[0] - x, point[1] - z):
                self.put(step * 2 if step >= 0 else -step * 2 - 1)
            x, z = point

"""The drawn map: sea, lakes, parks, woods, campuses, runways -> map.bin. Names on it -> names.json. Footpaths -> paths.bin

  python tools/build_surroundings.py CITY WORK        (after build_city.py)

From the Overture files in WORK/ov. cities/CITY/build.json names the areas that everybody knows ("known"), seen from far away.
"""

import base64
import collections
import re
import sys
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
import shapely
from PIL import Image, ImageFilter

from city import read_city
from common import PathWriter, only_letters, read_json, write_json

# The number of a kind in map.bin is its place in this list. The last three are lines
KINDS = ['campus', 'field', 'grass', 'park', 'wood', 'apron', 'water', 'river', 'runway', 'taxiway']
KIND_OF = {
    'university': 'campus', 'college': 'campus', 'education': 'campus', 'hospital': 'campus', 'military': 'campus',
    'park': 'park', 'garden': 'park', 'golf_course': 'park', 'cemetery': 'grass', 'grass': 'grass', 'recreation_ground': 'grass', 'pitch': 'grass',
    'meadow': 'grass', 'grassland': 'grass', 'nature_reserve': 'wood', 'fairway': 'park', 'forest': 'wood', 'wood': 'wood', 'scrub': 'grass', 'wetland': 'wood',
    'farmland': 'field', 'apron': 'apron', 'airport': 'field', 'airfield': 'field', 'aerodrome': 'field', 'village_green': 'grass', 'stadium': 'grass',
}  # fmt: skip
SMALLEST = {'campus': 50000, 'grass': 5000, 'park': 5000, 'wood': 9000, 'water': 2500, 'field': 30000, 'apron': 4000}  # square metres
WATER = ('stream', 'drain', 'ditch', 'swimming_pool', 'spring', 'waterfall', 'cape', 'shoal', 'bay', 'fountain')  # not drawn
PATHS = {'footway': 0, 'path': 0, 'pedestrian': 0, 'cycleway': 0, 'steps': 1}
AROUND = 20000  # metres of water beyond the squares


class Reader:
    def __init__(self, city, work):
        self.city, self.work = city, work

    def flat(self, coordinates):
        return np.column_stack(self.city.to_metres(coordinates[:, 1], coordinates[:, 0]))

    def rows(self, name, columns):
        table = pq.read_table(self.work / f'ov/{name}.parquet', columns=[*columns, 'geometry'])
        shapes = shapely.transform(shapely.from_wkb(table['geometry'].to_numpy(zero_copy_only=False)), self.flat)
        return zip(*(table[column].to_pylist() for column in columns), shapes, strict=True)


def without_holes(shape):
    """The 3D view fills simple outlines, so a shape with islands is cut through them."""
    if not shape.interiors:
        return [shape]
    hole = max(shape.interiors, key=lambda ring: shapely.area(shapely.polygons(ring)))
    x = shapely.centroid(hole).x
    west, south, east, north = shape.bounds
    halves = shapely.intersection(shape, [shapely.box(west - 1, south - 1, x, north + 1), shapely.box(x, south - 1, east + 1, north + 1)])
    return [piece for half in halves for part in shapely.get_parts(half) if shapely.get_type_id(part) == 3 for piece in without_holes(part)]


def drawn(kind, shape, box):
    """The outlines of one shape: [kind, points]"""
    shape = shapely.intersection(shapely.make_valid(shape), box)
    tolerance = 2.5 if kind == 'water' else 5
    for part in shapely.get_parts(shape):
        if shapely.get_type_id(part) != 3 or part.area < SMALLEST[kind]:
            continue
        holes = [ring for ring in part.interiors if shapely.area(shapely.polygons(ring)) > (900 if kind == 'water' else 8000)]
        part = shapely.make_valid(shapely.simplify(shapely.polygons(part.exterior, holes or None), tolerance))
        for whole in shapely.get_parts(part):
            if shapely.get_type_id(whole) != 3:
                continue
            for piece in without_holes(whole):
                if piece.area > 500:
                    yield kind, shapely.get_coordinates(piece.exterior)[:-1]


def write_map(reader, city):
    near = shapely.box(city.west - 9000, city.north - 9000, city.east + 9000, city.south + 9000)
    far = shapely.box(city.west - AROUND, city.north - AROUND, city.east + AROUND, city.south + AROUND)
    parts = []
    for name in ('land_use', 'land'):
        for kind, shape in reader.rows(name, ['class']):
            if kind in KIND_OF:
                parts += drawn(KIND_OF[kind], shape, near)
    water = [shape for kind, shape in reader.rows('wide_water', ['class']) if kind not in WATER and shapely.get_dimensions(shape) == 2]
    whole = shapely.union_all(shapely.make_valid(water))
    # the open sea goes on beyond what was loaded
    extra = read_json(city.folder / 'build.json').get('sea')
    if extra:
        whole = shapely.union(whole, shapely.box(*extra))
    parts += drawn('water', whole, far)
    lines = []
    for kind, shape in reader.rows('infrastructure', ['class']):
        if kind == 'apron':
            parts += drawn('apron', shape, near)
        if kind in ('runway', 'taxiway') and shapely.get_dimensions(shape) == 1:
            lines += [(kind, shapely.get_coordinates(line)) for line in shapely.get_parts(shapely.simplify(shape, 2))]
    for kind, shape in reader.rows('wide_water', ['class']):
        if kind in ('river', 'canal') and shapely.get_dimensions(shape) == 1:
            line = shapely.difference(shapely.intersection(shape, far), whole)
            lines += [('river', shapely.get_coordinates(part)) for part in shapely.get_parts(shapely.simplify(line, 6)) if part.length > 60]
    writer = PathWriter()
    parts = sorted([*parts, *lines], key=lambda part: KINDS.index(part[0]))
    for kind, points in parts:
        writer.put(KINDS.index(kind))
        writer.put(len(points))
        writer.put_steps([(round(x / 2), round(z / 2)) for x, z in points.tolist()])
    (city.data / 'map.bin').write_bytes(writer)
    print(dict(collections.Counter(kind for kind, _ in parts)), len(writer) // 1000, 'KB in map.bin')
    return whole


def write_paths(reader, city):
    writer, count = PathWriter(), 0
    inside = shapely.box(city.west, city.north, city.east, city.south)
    for kind, subclass, levels, line in reader.rows('segment', ['class', 'subclass', 'level_rules']):
        # pavements and crossings belong to the roads. Bridges and tunnels are not on the ground
        if kind not in PATHS or subclass or levels or line.length < 4 or not shapely.contains(inside, line):
            continue
        points = np.round(shapely.get_coordinates(shapely.simplify(line, 0.3)) * 4).astype(int).tolist()
        writer.put(PATHS[kind])
        writer.put(len(points))
        writer.put_steps(points)
        count += 1
    (city.data / 'paths.bin').write_bytes(writer)
    print(count, 'paths', len(writer) // 1000, 'KB')


def write_soil(city, work, water):
    """What the ground is made of, from the satellite picture: soil.webp, red: how green, green: how bare and bright."""
    size = 2048
    colours = np.asarray(Image.open(work / 'sat.png').convert('RGB').resize((size, size), Image.LANCZOS)).astype(float)
    red, green, blue = (colours[..., i] for i in range(3))
    # how much greener than the streets and roofs of this city, whose picture has a tint of its own
    greenness = 2 * green - red - blue
    west, north, side = city.pictures['soil']
    base = read_json(city.data / 'base.json')['density']
    dense = np.frombuffer(base64.b64decode(base['d']), np.uint8).reshape(base['nz'], base['nx'])
    x = west + (np.arange(size) + 0.5) * side / size
    z = north + (np.arange(size) + 0.5) * side / size
    column = np.clip((x - base['x0']) // base['size'], 0, base['nx'] - 1).astype(int)
    row = np.clip((z - base['z0']) // base['size'], 0, base['nz'] - 1).astype(int)
    built = dense[row[:, None], column[None, :]] > 90
    dry = ~shapely.contains_xy(water, x[None, :], z[:, None])
    low, high = np.percentile(greenness[built & dry], 70), np.percentile(greenness[~built & dry], 80)
    light = (red + green + blue) / 3
    trees = np.clip((greenness - low) / max(8, high - low), 0, 1) * dry
    dryness = red - blue
    bare = np.clip((dryness - np.percentile(dryness[dry], 80)) / 30, 0, 1) * np.clip((light - np.percentile(light[dry], 60)) / 40, 0, 1) * (1 - trees) * dry
    sheet = np.stack([trees, bare, np.zeros_like(bare)], -1)
    picture = Image.fromarray((sheet * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
    picture.save(city.data / 'soil.webp', quality=72, method=6)
    print('green', round(float(trees.mean()), 3), 'bare', round(float(bare.mean()), 3))


def write_names(reader, city):
    """[name, in the language of the state, in Hindi, x, z, rank, kind]. Rank 1 shows from far away, 2 from closer, 3 near the ground"""
    build = read_json(city.folder / 'build.json')
    known, own, rows, taken = [only_letters(name) for name in build['known']], build['language'], [], []

    def add(names, x, z, rank, kind, apart):
        common = dict(names['common'] or [])
        text = common.get('en') or names['primary']
        key = only_letters(text)
        if not re.match(r'[A-Za-z]', text) or len(text) > 34 or re.search(r'\bWard\b', text) or any(k == key and abs(x - a) + abs(z - b) < 4000 for k, a, b in taken):
            return
        rank = 1 if key in known else rank
        if any(abs(x - a) + abs(z - b) < apart for _, a, b in taken) and rank > 1:
            return
        taken.append((key, x, z))
        rows.append([text, common.get(own, ''), common.get('hi', ''), round(x), round(z), rank, kind])

    areas = [(names, kind, point) for names, kind, point in reader.rows('division', ['names', 'subtype']) if city.contains(point.x, point.y) and kind != 'county']
    areas.sort(key=lambda row: (only_letters(dict(row[0]['common'] or []).get('en') or row[0]['primary']) not in known, -len(row[0]['common'] or []), {'locality': 0, 'macrohood': 1, 'neighborhood': 2}.get(row[1], 3)))
    for names, kind, point in areas:
        is_wide = kind == 'macrohood' or len(names['common'] or []) > 2
        add(names, point.x, point.y, 2 if is_wide else 3, 'area', 1100 if is_wide else 520)
    for file, kind, words, least in (('water', 'water', ('lake', 'river', 'reservoir', 'ocean', 'water', 'bay'), 60000), ('land_use', 'green', ('park', 'garden', 'nature_reserve', 'golf_course'), 60000)):
        found = [(names, shape) for names, sort, shape in reader.rows(file, ['names', 'class']) if names and sort in words and shape.area > least]
        for names, shape in sorted(found, key=lambda row: -row[1].area):
            spot = shapely.point_on_surface(shapely.intersection(shape, shapely.box(city.west, city.north, city.east, city.south)))
            if not spot.is_empty:
                add(names, spot.x, spot.y, 2 if shape.area > 400000 else 3, kind, 500)
    for text, local, hindi, lat, lon, rank, kind in build['names']:
        x, z = city.to_metres(lat, lon)
        rows = [row for row in rows if row[6] == 'area' or abs(row[3] - x) + abs(row[4] - z) > 700]
        rows.append([text, local, hindi, round(x), round(z), rank, kind])
    write_json(city.data / 'names.json', rows)
    print(len(rows), 'names, not found:', [name for name in build['known'] if only_letters(name) not in {only_letters(row[0]) for row in rows}])


def main():
    city, work = read_city(sys.argv[1]), Path(sys.argv[2])
    reader = Reader(city, work)
    water = write_map(reader, city)
    shapely.prepare(water)
    write_soil(city, work, water)
    write_names(reader, city)
    write_paths(reader, city)


if __name__ == '__main__':
    main()

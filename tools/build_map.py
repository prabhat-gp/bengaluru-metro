"""The drawn map: parks, forests, lakes, campuses, runways -> map.bin. Names of areas, lakes, sights -> names.json.

python tools/build_map.py TILES OUT      after get_map.mjs. OUT is the folder with net.json. Then run build_names.py
"""

import collections

from common import PathWriter, distance, folders, read_json, simplify, to_metres, write_json

# The number of a kind in map.bin is its place in this list. The last three are lines
KINDS = ['campus', 'field', 'grass', 'park', 'wood', 'apron', 'water', 'river', 'runway', 'taxiway']
SMALLEST = {'campus': 60000, 'grass': 16000, 'wood': 20000, 'water': 7000}  # square metres
SMALLEST_OTHER = 9000
LEFT, RIGHT, TOP, BOTTOM = -34000, 40000, -37000, 37000  # metres

# Names with rank 1 show from far away, 2 from closer, 3 near the ground
WELL_KNOWN = (
    'Yelahanka|Hebbal|Whitefield|Kengeri|Electronic City|Jayanagar|Koramangala|Rajajinagar|Malleswaram|Peenya|'
    'Banashankari|HSR Layout|Marathahalli|Bellandur|KR Puram|Hennur|RT Nagar|Vijayanagar|Nagarabhavi|'
    'Rajarajeshwari Nagar|Indiranagar|Basavanagudi|JP Nagar|BTM Layout|Varthur|Sarjapura|Begur|Banaswadi|Jalahalli|'
    'Bagaluru|Anekal|Jigani|Attibele|Hesaraghatta|Nelamangala|Hoskote|Bannerughatta|Uttarahalli|Jakkur|'
    'Vidyaranyapura|Mahadevapura|Chandapura'
).split('|')

# name, Kannada, Hindi, latitude, longitude, kind of name, rank
NATURE = [
    ('Ulsoor Lake', 'ಹಲಸೂರು ಕೆರೆ', 'हलसूरु झील', 12.983, 77.620, 'water', 2),
    ('Bellandur Lake', 'ಬೆಳ್ಳಂದೂರು ಕೆರೆ', 'बेल्लंदूर झील', 12.935, 77.665, 'water', 1),
    ('Varthur Lake', 'ವರ್ತೂರು ಕೆರೆ', 'वर्थूर झील', 12.943, 77.740, 'water', 2),
    ('Hebbal Lake', 'ಹೆಬ್ಬಾಳ ಕೆರೆ', 'हेब्बाल झील', 13.047, 77.587, 'water', 2),
    ('Madiwala Lake', 'ಮಡಿವಾಳ ಕೆರೆ', 'मडिवाला झील', 12.906, 77.616, 'water', 2),
    ('Agara Lake', 'ಅಗರ ಕೆರೆ', 'अगरा झील', 12.921, 77.641, 'water', 2),
    ('Sankey Tank', 'ಸ್ಯಾಂಕಿ ಕೆರೆ', 'सैंकी टैंक', 13.010, 77.574, 'water', 2),
    ('Hesaraghatta Lake', 'ಹೆಸರಘಟ್ಟ ಕೆರೆ', 'हेसरघट्टा झील', 13.150, 77.487, 'water', 1),
    ('Jakkur Lake', 'ಜಕ್ಕೂರು ಕೆರೆ', 'जक्कूर झील', 13.088, 77.611, 'water', 2),
    ('Cubbon Park', 'ಕಬ್ಬನ್ ಪಾರ್ಕ್', 'कब्बन पार्क', 12.9763, 77.5929, 'green', 2),
    ('Lalbagh', 'ಲಾಲ್‌ಬಾಗ್', 'लालबाग', 12.9497, 77.5850, 'green', 2),
    ('Bannerghatta National Park', 'ಬನ್ನೇರುಘಟ್ಟ ರಾಷ್ಟ್ರೀಯ ಉದ್ಯಾನ', 'बन्नेरघट्टा राष्ट्रीय उद्यान', 12.775, 77.575, 'green', 1),
    ('Turahalli Forest', 'ತುರಹಳ್ಳಿ ಅರಣ್ಯ', 'तुरहल्ली वन', 12.887, 77.527, 'green', 2),
    ('Kempegowda International Airport', 'ಕೆಂಪೇಗೌಡ ವಿಮಾನ ನಿಲ್ದಾಣ', 'केम्पेगौड़ा एयरपोर्ट', 13.199, 77.706, 'field', 1),
    ('HAL Airport', 'ಎಚ್‌ಎಎಲ್ ವಿಮಾನ ನಿಲ್ದಾಣ', 'एचएएल एयरपोर्ट', 12.950, 77.668, 'field', 2),
]
SHAPES_OF = {'water': ['water'], 'green': ['park', 'wood', 'grass'], 'field': ['field']}

# name, Kannada, Hindi, x, z, rank. They have models of their own in src/scene/city/landmarks
SIGHTS = [
    ('ISKCON Temple', 'ಇಸ್ಕಾನ್ ದೇವಸ್ಥಾನ', 'इस्कॉन मंदिर', -4533, -3771, 2),
    ('UB City', 'ಯುಬಿ ಸಿಟಿ', 'यूबी सिटी', 340, 430, 2),
    ('World Trade Center', 'ವರ್ಲ್ಡ್ ಟ್ರೇಡ್ ಸೆಂಟರ್', 'वर्ल्ड ट्रेड सेंटर', -3985, -4049, 3),
    ('High Court', 'ಹೈಕೋರ್ಟ್', 'हाई कोर्ट', -30, -242, 3),
    ('Bangalore Palace', 'ಬೆಂಗಳೂರು ಅರಮನೆ', 'बेंगलुरु पैलेस', -90, -2540, 2),
    ('Chinnaswamy Stadium', 'ಚಿನ್ನಸ್ವಾಮಿ ಕ್ರೀಡಾಂಗಣ', 'चिन्नास्वामी स्टेडियम', 725, -348, 3),
]

Name = collections.namedtuple('Name', 'text kind rank x z kannada hindi')


def is_on_map(points):
    xs, zs = zip(*points, strict=True)
    return max(xs) >= LEFT and min(xs) <= RIGHT and max(zs) >= TOP and min(zs) <= BOTTOM


def area_of(ring):
    twice = sum(x * ring[i - 1][1] - z * ring[i - 1][0] for i, (x, z) in enumerate(ring))
    return abs(twice) / 2


def outlines(shapes):
    for kind, ring in shapes:
        if not is_on_map(ring):
            continue
        if distance(ring[0], ring[-1]) < 3:
            ring = ring[:-1]
        ring = simplify([*ring, ring[0]], 9 if kind == 'water' else 11)[:-1]
        if len(ring) > 2 and area_of(ring) >= SMALLEST.get(kind, SMALLEST_OTHER):
            yield kind, ring


def write_map(shapes, lines, path):
    """Each shape as the number of its kind, how many points it has, and the points in steps of 2 m."""
    parts = [*outlines(shapes), *((kind, line) for kind, line in lines if len(line) > 1 and is_on_map(line))]
    parts.sort(key=lambda part: KINDS.index(part[0]))
    writer = PathWriter()
    for kind, points in parts:
        writer.put(KINDS.index(kind))
        writer.put(len(points))
        writer.put_steps([(round(x / 2), round(z / 2)) for x, z in points])
    path.write_bytes(writer)
    print(dict(collections.Counter(kind for kind, _ in parts)), len(writer), 'bytes in map.bin')


def tidy(name):
    return name.split(',')[0].replace('J. P.', 'JP').strip()


def key_of(name):
    return ''.join(c for c in tidy(name).lower() if c.isalnum())


def in_script(text, first, last):
    """The text, if it has letters of this script."""
    return text if any(first <= c <= last for c in text or '') else ''


def in_kannada(text):
    return in_script(text, '\u0c80', '\u0cff')


def in_hindi(text):
    return in_script(text, '\u0900', '\u097f')


class AreaNames:
    """Every area once, with the names that the map tiles have for it."""

    def __init__(self, map_names):
        self.rows = []
        self.placed = collections.defaultdict(list)
        self.in_tiles = collections.defaultdict(list)
        for name in map_names:
            self.in_tiles[key_of(name.text)].append(name)

    def add(self, text, x, z, rank, kannada='', hindi=''):
        text, key = tidy(text), key_of(text)
        if any(distance((x, z), other) < 2500 for other in self.placed[key]):
            return
        self.placed[key].append((x, z))
        same = [name for name in self.in_tiles[key] if distance((name.x, name.z), (x, z)) < 2500]
        kannada = kannada or next(filter(None, (in_kannada(name.kannada) for name in same)), '')
        hindi = hindi or next(filter(None, (in_hindi(name.hindi) for name in same)), '')
        self.rows.append([text, kannada, hindi, int(x), int(z), rank, 'area'])


def area_names(map_names, net):
    outline = net['district']
    xs, zs = outline[::2], outline[1::2]

    def is_in_district(x, z, margin=1500):
        return min(xs) - margin < x < max(xs) + margin and min(zs) - margin < z < max(zs) + margin

    nearby = [name for name in map_names if is_in_district(name.x, name.z)]
    suburbs = [name for name in nearby if name.kind in ('suburb', 'town')]
    areas = [place for place in net['places'] if place[1] == 'Area']
    names = AreaNames(map_names)
    for text in WELL_KNOWN:
        spots = [
            *((x, z) for name, _, x, z, *_ in areas if key_of(name) == key_of(text)),
            *((name.x, name.z) for name in [*suburbs, *nearby] if key_of(name.text) == key_of(text)),
        ]
        if spots:
            names.add(text, *spots[0], 1)
        else:
            print('not found:', text)
    for name in suburbs:
        names.add(name.text, name.x, name.z, 2, in_kannada(name.kannada), in_hindi(name.hindi))
    for text, _, x, z, *_ in areas:
        if is_in_district(x, z, -500):
            names.add(text, x, z, 3)
    return names.rows


def is_inside(ring, x, z):
    inside = False
    for i, (ax, az) in enumerate(ring):
        bx, bz = ring[i - 1]
        if (az > z) != (bz > z) and x < (bx - ax) * (z - az) / (bz - az) + ax:
            inside = not inside
    return inside


def middle(ring):
    return sum(x for x, _ in ring) / len(ring), sum(z for _, z in ring) / len(ring)


def nature_names(shapes):
    """A lake or park whose position is not on its shape goes to the middle of the nearest one."""
    rows = []
    for name, kannada, hindi, lat, lon, kind, rank in NATURE:
        position = to_metres(lat, lon)
        rings = [ring for shape, ring in shapes if shape in SHAPES_OF[kind]]
        if not any(is_inside(ring, *position) for ring in rings):
            nearest = min(map(middle, rings), key=lambda spot: distance(spot, position))
            print(name, 'is not on a shape, the nearest is', int(distance(nearest, position)), 'm away')
            if distance(nearest, position) < 700:
                position = nearest
        rows.append([name, kannada, hindi, *map(int, position), rank, kind])
    return rows


def main():
    tiles, out = folders(__doc__, 2)
    drawn = read_json(tiles / 'map_shapes.json')
    write_map(drawn['shapes'], drawn['lines'], out / 'map.bin')
    map_names = [Name(*name) for name in drawn['names'] if name[0]]
    rows = [
        *area_names(map_names, read_json(out / 'net.json')),
        *nature_names(drawn['shapes']),
        *([*sight, 'sight'] for sight in SIGHTS),
    ]
    write_json(out / 'names.json', rows)
    print(len(rows), 'names')


if __name__ == '__main__':
    main()

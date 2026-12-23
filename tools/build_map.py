"""The drawn map: parks, forests, lakes, campuses, runways and area names -> public/data/map.bin and names.json
python3 -I build_map.py map_shapes.json mask.npz OUT_FOLDER      (needs numpy and Pillow; OUT_FOLDER must hold net.json)
map_shapes.json comes from get_map.mjs. mask.npz has veg and built: how green and how built-up every 78 m is, 0 to 1, read from a satellite picture once.
Write - instead of mask.npz to keep the land.webp that is there; that is the normal case.

map.bin: whole numbers of 7 bits per byte, the 8th bit says that more follow. One shape after the other: kind, number of points, then x and z in steps of 2 m,
each as the difference to the point before, sign in the lowest bit.
Kinds: 0 campus, 1 airfield, 2 grass, 3 park, 4 forest, 5 apron, 6 lake, 7 river (a line), 8 runway (a line), 9 taxiway (a line)"""
import json, sys, os, numpy as np
from PIL import Image, ImageFilter
src, npz, out = sys.argv[1:4]
S = json.load(open(src)); KIND = {'campus': 0, 'field': 1, 'grass': 2, 'park': 3, 'wood': 4, 'apron': 5, 'water': 6, 'river': 7, 'runway': 8, 'taxiway': 9}
X0, X1, Z0, Z1 = -34000, 40000, -37000, 37000
def area(p): x, z = p[:, 0], p[:, 1]; return abs(np.dot(x, np.roll(z, 1)) - np.dot(z, np.roll(x, 1))) / 2
def thin(p, e):   # Douglas-Peucker: drop points that hardly change the outline
    keep = np.zeros(len(p), bool); keep[[0, -1]] = 1; st = [(0, len(p) - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        d = p[b] - p[a]; l = np.hypot(*d); q = p[a + 1:b] - p[a]
        h = np.abs(q[:, 0] * d[1] - q[:, 1] * d[0]) / l if l > 1 else np.hypot(q[:, 0], q[:, 1]); k = int(h.argmax())
        if h[k] > e: k += a + 1; keep[k] = 1; st += [(a, k), (k, b)]
    return p[keep]
rows = []; stat = {}
for kind, ring, a in S['shapes']:
    k = KIND.get(kind)
    if k is None: continue
    p = np.array(ring, float)
    if p[:, 0].max() < X0 or p[:, 0].min() > X1 or p[:, 1].max() < Z0 or p[:, 1].min() > Z1: continue
    if np.hypot(*(p[0] - p[-1])) < 3: p = p[:-1]
    p = thin(np.vstack([p, p[:1]]), 9 if k in (6,) else 11)[:-1]
    if len(p) < 3 or area(p) < {0: 60000, 2: 16000, 3: 9000, 4: 20000, 6: 7000}.get(k, 9000): continue
    rows.append((k, np.clip(np.round(p / 2), -32000, 32000).astype('<i2')))
for kind, line in S['lines']:
    k = KIND.get(kind); p = np.array(line, float)
    if k is None or len(p) < 2 or p[:, 0].max() < X0 or p[:, 0].min() > X1 or p[:, 1].max() < Z0 or p[:, 1].min() > Z1: continue
    rows.append((k, np.clip(np.round(p / 2), -32000, 32000).astype('<i2')))
rows.sort(key=lambda r: r[0]); b = bytearray()
def num(v):
    while v > 127: b.append(v & 127 | 128); v >>= 7
    b.append(v)
for k, p in rows:
    s = stat.setdefault(k, [0, 0]); s[0] += 1; s[1] += len(p); num(k); num(len(p)); q = [0, 0]
    for x, z in p.tolist():
        for i, v in enumerate((x, z)): d = v - q[i]; q[i] = v; num(d * 2 if d >= 0 else -d * 2 - 1)
os.makedirs(out, exist_ok=True); open(out + '/map.bin', 'wb').write(b); print(stat, len(b), 'bytes in map.bin')
# red: green land, green: built-up, both soft; covers x -36..44 km, z -42..38 km
if npz != '-': m = np.load(npz); im = Image.fromarray(np.dstack([m['veg'] * 255, m['built'] * 255, np.zeros_like(m['veg'])]).astype('uint8')); im.save(out + '/land.webp', quality=66, method=6); print('land.webp', os.path.getsize(out + '/land.webp'))

# names of areas, lakes and parks: [name, Kannada, Hindi, x, z, rank, kind]. rank 1 shows from far away, 2 from closer, 3 near the ground
TOP = """Yelahanka|Hebbal|Whitefield|Kengeri|Electronic City|Jayanagar|Koramangala|Rajajinagar|Malleswaram|Peenya|Banashankari|HSR Layout|Marathahalli|Bellandur|KR Puram|Hennur|RT Nagar|Vijayanagar|Nagarabhavi|Rajarajeshwari Nagar|Indiranagar|Basavanagudi|JP Nagar|BTM Layout|Varthur|Sarjapura|Begur|Banaswadi|Jalahalli|Bagaluru|Anekal|Jigani|Attibele|Hesaraghatta|Nelamangala|Hoskote|Bannerughatta|Uttarahalli|Jakkur|Vidyaranyapura|Mahadevapura|Chandapura""".split('|')
net = json.load(open(out + '/net.json')); clean = lambda s: s.split(',')[0].replace('J. P.', 'JP').strip(); key = lambda s: ''.join(c for c in clean(s).lower() if c.isalnum())
import re; script = lambda s, a, b: s if s and any(a <= ord(c) <= b for c in s) else ''
tiles = {}; [tiles.setdefault(key(n[0]), []).append(n) for n in S['names'] if n[0]]
ds = np.array(net['district'], float).reshape(-1, 2)
def inside(x, z, g=1500): return ds[:, 0].min() - g < x < ds[:, 0].max() + g and ds[:, 1].min() - g < z < ds[:, 1].max() + g
def names_of(n, x, z):   # the same place in the map tiles, for its other names
    l = [q for q in tiles.get(key(n), []) if np.hypot(q[3] - x, q[4] - z) < 2500]; kn = next((script(q[5], 0xc80, 0xcff) for q in l if script(q[5], 0xc80, 0xcff)), ''); hi = next((script(q[6], 0x900, 0x97f) for q in l if script(q[6], 0x900, 0x97f)), ''); return kn, hi
O = []; have = {}
def put(n, x, z, rank, kn='', hi=''):
    n = clean(n); k = key(n)
    if any(np.hypot(x - a, z - b) < 2500 for a, b in have.get(k, [])): return
    have.setdefault(k, []).append((x, z)); a, b = names_of(n, x, z); O.append([n, kn or a, hi or b, int(x), int(z), rank, 'area'])
areas = [p for p in net['places'] if p[1] == 'Area']; sub = [n for n in S['names'] if n[1] in ('suburb', 'town') and inside(n[3], n[4])]
for n in TOP:
    c = [(p[2], p[3]) for p in areas if key(p[0]) == key(n)] + [(q[3], q[4]) for q in sub if key(q[0]) == key(n)] + [(q[3], q[4]) for q in S['names'] if key(q[0]) == key(n) and inside(q[3], q[4])]
    if c: put(n, *c[0], 1)
    else: print('not found:', n)
for q in sub: put(q[0], q[3], q[4], 2, script(q[5], 0xc80, 0xcff), script(q[6], 0x900, 0x97f))
for p in areas:
    if inside(p[2], p[3], -500): put(p[0], p[2], p[3], 3)
# lakes and parks people know. The place is checked against the shapes: it has to lie on one of the right kind, or within 700 m of its middle
GREEN = [('Ulsoor Lake', 'ಹಲಸೂರು ಕೆರೆ', 'हलसूरु झील', 12.983, 77.620, 'water', 2), ('Bellandur Lake', 'ಬೆಳ್ಳಂದೂರು ಕೆರೆ', 'बेल्लंदूर झील', 12.935, 77.665, 'water', 1), ('Varthur Lake', 'ವರ್ತೂರು ಕೆರೆ', 'वर्थूर झील', 12.943, 77.740, 'water', 2), ('Hebbal Lake', 'ಹೆಬ್ಬಾಳ ಕೆರೆ', 'हेब्बाल झील', 13.047, 77.587, 'water', 2),
 ('Madiwala Lake', 'ಮಡಿವಾಳ ಕೆರೆ', 'मडिवाला झील', 12.906, 77.616, 'water', 2), ('Agara Lake', 'ಅಗರ ಕೆರೆ', 'अगरा झील', 12.921, 77.641, 'water', 2), ('Sankey Tank', 'ಸ್ಯಾಂಕಿ ಕೆರೆ', 'सैंकी टैंक', 13.010, 77.574, 'water', 2), ('Hesaraghatta Lake', 'ಹೆಸರಘಟ್ಟ ಕೆರೆ', 'हेसरघट्टा झील', 13.150, 77.487, 'water', 1), ('Jakkur Lake', 'ಜಕ್ಕೂರು ಕೆರೆ', 'जक्कूर झील', 13.088, 77.611, 'water', 2),
 ('Cubbon Park', 'ಕಬ್ಬನ್ ಪಾರ್ಕ್', 'कब्बन पार्क', 12.9763, 77.5929, 'green', 2), ('Lalbagh', 'ಲಾಲ್‌ಬಾಗ್', 'लालबाग', 12.9497, 77.5850, 'green', 2), ('Bannerghatta National Park', 'ಬನ್ನೇರುಘಟ್ಟ ರಾಷ್ಟ್ರೀಯ ಉದ್ಯಾನ', 'बन्नेरघट्टा राष्ट्रीय उद्यान', 12.775, 77.575, 'green', 1), ('Turahalli Forest', 'ತುರಹಳ್ಳಿ ಅರಣ್ಯ', 'तुरहल्ली वन', 12.887, 77.527, 'green', 2),
 ('Kempegowda International Airport', 'ಕೆಂಪೇಗೌಡ ವಿಮಾನ ನಿಲ್ದಾಣ', 'केम्पेगौड़ा एयरपोर्ट', 13.199, 77.706, 'field', 1), ('HAL Airport', 'ಎಚ್‌ಎಎಲ್ ವಿಮಾನ ನಿಲ್ದಾಣ', 'एचएएल एयरपोर्ट', 12.950, 77.668, 'field', 2)]
IS = {'water': ('water',), 'green': ('park', 'wood', 'grass'), 'field': ('field',)}
def has(r, x, z):
    c = False; j = len(r) - 1
    for i in range(len(r)):
        (a, b), (e, f) = r[i], r[j]
        if (b > z) != (f > z) and x < (e - a) * (z - b) / (f - b) + a: c = not c
        j = i
    return c
for n, kn, hi, la, lo, kind, rank in GREEN:
    x, z = (lo - 77.5929) * 108480, -(la - 12.9757) * 110640; l = [r for k, r, a in S['shapes'] if k in IS[kind]]; hit = [r for r in l if has(r, x, z)]
    if not hit: near = sorted(l, key=lambda r: np.hypot(np.mean([q[0] for q in r]) - x, np.mean([q[1] for q in r]) - z))[0]; m = np.mean(near, axis=0); d = np.hypot(m[0] - x, m[1] - z); print(n, 'not on a shape, nearest', int(d), 'm'); (x, z) = m if d < 700 else (x, z)
    O.append([n, kn, hi, int(x), int(z), rank, kind])
# buildings that have their own model in src/scene/landmarks.js
O += [['ISKCON Temple', 'ಇಸ್ಕಾನ್ ದೇವಸ್ಥಾನ', 'इस्कॉन मंदिर', -4533, -3771, 2, 'sight'], ['UB City', 'ಯುಬಿ ಸಿಟಿ', 'यूबी सिटी', 340, 430, 2, 'sight'], ['World Trade Center', 'ವರ್ಲ್ಡ್ ಟ್ರೇಡ್ ಸೆಂಟರ್', 'वर्ल्ड ट्रेड सेंटर', -3985, -4049, 3, 'sight'], ['High Court', 'ಹೈಕೋರ್ಟ್', 'हाई कोर्ट', -30, -242, 3, 'sight'], ['Bangalore Palace', 'ಬೆಂಗಳೂರು ಅರಮನೆ', 'बेंगलुरु पैलेस', -90, -2540, 2, 'sight'], ['Chinnaswamy Stadium', 'ಚಿನ್ನಸ್ವಾಮಿ ಕ್ರೀಡಾಂಗಣ', 'चिन्नास्वामी स्टेडियम', 725, -348, 3, 'sight']]
json.dump(O, open(out + '/names.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); import collections
print(len(O), 'names', collections.Counter(o[5] for o in O), 'with Kannada', sum(1 for o in O if o[1]), 'with Hindi', sum(1 for o in O if o[2]), os.path.getsize(out + '/names.json'), 'bytes')

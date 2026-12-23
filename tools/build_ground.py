"""Joins the satellite tiles from get_satellite.mjs into the two ground pictures.

  python build_ground.py TILES WORK OUT

Writes WORK/sat.png (used by build_city.py for tree cover) and OUT/ground.js (what the page loads).
"""
import base64, io, json, sys
from PIL import Image

TILES, WORK, OUT = sys.argv[1:4]
META = json.load(open(f'{TILES}/meta.json')); done = {}
for name, size, quality in (('city', 2048, 74), ('wide', 1536, 70)):
    m = META[name]; x0, x1, y0, y1 = int(m['a']), int(m['b']), int(m['c']), int(m['d'])
    sheet = Image.new('RGB', ((x1 - x0 + 1) * 256, (y1 - y0 + 1) * 256))
    for x in range(x0, x1 + 1):
        for y in range(y0, y1 + 1):
            sheet.paste(Image.open(f"{TILES}/{m['z']}_{x}_{y}.jpg").convert('RGB').resize((256, 256)), ((x - x0) * 256, (y - y0) * 256))
    crop = sheet.crop((int((m['a'] - x0) * 256), int((m['c'] - y0) * 256), int((m['b'] - x0) * 256), int((m['d'] - y0) * 256)))
    if name == 'city': crop.save(f'{WORK}/sat.png')
    b = io.BytesIO(); crop.resize((size, size), Image.LANCZOS).save(b, 'WEBP', quality=quality, method=6); done[name] = b.getvalue()
    print(name, crop.size, len(done[name]) // 1000, 'KB')
open(f'{OUT}/ground.js', 'w').write('window.METRO_GROUND={' + ','.join(f"{k}:'data:image/webp;base64,{base64.b64encode(v).decode()}'" for k, v in done.items()) + '}')

"""Joins the satellite tiles from get_satellite.mjs into one picture. The page does not show it: build_city.py reads from it where it is green.

  python build_ground.py TILES WORK

Writes WORK/sat.png.
"""
import json, sys
from PIL import Image

TILES, WORK = sys.argv[1:3]
m = json.load(open(f'{TILES}/meta.json'))['city']; x0, x1, y0, y1 = int(m['a']), int(m['b']), int(m['c']), int(m['d'])
sheet = Image.new('RGB', ((x1 - x0 + 1) * 256, (y1 - y0 + 1) * 256))
for x in range(x0, x1 + 1):
    for y in range(y0, y1 + 1):
        sheet.paste(Image.open(f"{TILES}/{m['z']}_{x}_{y}.jpg").convert('RGB').resize((256, 256)), ((x - x0) * 256, (y - y0) * 256))
crop = sheet.crop((int((m['a'] - x0) * 256), int((m['c'] - y0) * 256), int((m['b'] - x0) * 256), int((m['d'] - y0) * 256)))
crop.save(f'{WORK}/sat.png'); print(crop.size)

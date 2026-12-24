"""Joins the satellite tiles from get_satellite.mjs into one picture, where build_city.py sees how green the city is.

python tools/build_ground.py TILES WORK      writes WORK/sat.png
"""

from PIL import Image

from common import folders, read_json

SIZE = 256  # pixels of a tile

tiles, work = folders(__doc__, 2)
city = read_json(tiles / 'meta.json')
columns = range(int(city['left']), int(city['right']) + 1)
rows = range(int(city['top']), int(city['bottom']) + 1)

sheet = Image.new('RGB', (len(columns) * SIZE, len(rows) * SIZE))
for x in columns:
    for y in rows:
        tile = Image.open(tiles / f'{city["zoom"]}_{x}_{y}.jpg').convert('RGB').resize((SIZE, SIZE))
        sheet.paste(tile, ((x - columns[0]) * SIZE, (y - rows[0]) * SIZE))

left, right = (int((city[side] - columns[0]) * SIZE) for side in ('left', 'right'))
top, bottom = (int((city[side] - rows[0]) * SIZE) for side in ('top', 'bottom'))
picture = sheet.crop((left, top, right, bottom))
picture.save(work / 'sat.png')
print(picture.size)

"""The colours of the ground from space -> WORK/sat.png (the city) and public/data/CITY/land.webp (the land around it)

  python tools/get_satellite.py CITY WORK

Sentinel-2 cloudless 2016/2017 by EOX, CC BY 4.0. city.json says which squares they show: "pictures".
"""

import io
import math
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

from city import read_city

ADDRESS = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'
SIZE = 256


def tile_at(lat, lon, zoom):
    angle = math.radians(lat)
    return (lon + 180) / 360 * 2**zoom, (1 - math.log(math.tan(angle) + 1 / math.cos(angle)) / math.pi) / 2 * 2**zoom


def picture_of(city, square, zoom, folder):
    x, z, size = square
    west, north = tile_at(*city.to_degrees(x, z), zoom)
    east, south = tile_at(*city.to_degrees(x + size, z + size), zoom)
    columns, rows = range(int(west), int(east) + 1), range(int(north), int(south) + 1)
    folder.mkdir(parents=True, exist_ok=True)

    def get(place):
        path = folder / f'{zoom}_{place[0]}_{place[1]}.jpg'
        if not path.exists():
            request = urllib.request.Request(ADDRESS.format(z=zoom, x=place[0], y=place[1]), headers={'User-Agent': 'city-3d-builder/0.1'})
            for attempt in range(4):
                try:
                    path.write_bytes(urllib.request.urlopen(request, timeout=30).read())
                    break
                except OSError:
                    if attempt == 3:
                        raise
        return place, path

    sheet = Image.new('RGB', (len(columns) * SIZE, len(rows) * SIZE))
    with ThreadPoolExecutor(6) as pool:
        for (i, j), path in pool.map(get, [(i, j) for i in columns for j in rows]):
            sheet.paste(Image.open(io.BytesIO(path.read_bytes())).convert('RGB'), ((i - columns[0]) * SIZE, (j - rows[0]) * SIZE))
    corner = [round((value - first) * SIZE) for value, first in ((west, columns[0]), (north, rows[0]), (east, columns[0]), (south, rows[0]))]
    return sheet.crop(corner)


def main():
    city, work = read_city(sys.argv[1]), Path(sys.argv[2])
    city.data.mkdir(parents=True, exist_ok=True)
    near = picture_of(city, city.pictures['soil'], 14, work / 'tiles')
    near.save(work / 'sat.png')
    far = picture_of(city, city.pictures['land'], 11, work / 'tiles')
    far.resize((1024, 1024), Image.LANCZOS).save(city.data / 'land.webp', quality=74, method=6)
    print(city.id, near.size, far.size)


if __name__ == '__main__':
    main()

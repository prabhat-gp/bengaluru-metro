"""What the ground is made of, from the satellite picture: soil.webp, red: how green, green: how bare and bright (1 pixel is 16 m)

python tools/build_soil.py CITY WORK      needs WORK/sat.png (see build_ground.py)
"""

import sys

import numpy as np
from PIL import Image, ImageFilter

from city import read_city

SIZE = 2048
data, work = read_city(sys.argv[1]).data, sys.argv[2]
colours = np.asarray(Image.open(f'{work}/sat.png').convert('RGB').resize((SIZE, SIZE), Image.LANCZOS)).astype(float)
red, green, blue = (colours[..., i] for i in range(3))
light = (red + green + blue) / 3
# as in build_city.py: the green of trees is dark, that of lawns is light, and lakes are dark and blue
trees = np.clip((340 - red - green - blue) / 140, 0, 1) * np.clip((green - red + 15) / 22, 0, 1) * (blue - red < 9)
lawns = np.clip((2 * green - red - blue - 4) / 22, 0, 1)
bare = np.clip((red - blue - 34) / 50, 0, 1) * np.clip((light - 95) / 50, 0, 1)
sheet = np.stack([np.maximum(trees, lawns), bare, np.zeros_like(bare)], -1)
picture = Image.fromarray((sheet * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6))
picture.save(f'{data}/soil.webp', quality=72, method=6)
picture.resize((512, 512), Image.LANCZOS).save(f'{data}/soil-first.webp', quality=66, method=6)  # so the city shows up sooner
print('green', round(float(np.maximum(trees, lawns).mean()), 3), 'bare', round(float(bare.mean()), 3))

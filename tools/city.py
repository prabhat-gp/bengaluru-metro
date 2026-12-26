"""The measures of a city for the scripts: cities/CITY/city.json, the same file the site reads."""

import json
from pathlib import Path

ROOT = Path(__file__).parent.parent


class City:
    def __init__(self, id):
        self.id = id
        self.folder = ROOT / 'cities' / id
        self.data = ROOT / 'public/data' / id
        for key, value in json.loads((self.folder / 'city.json').read_text(encoding='utf-8')).items():
            setattr(self, key, value)
        i, j, nx, nz = self.squares  # squares of 1 km
        self.west, self.north, self.east, self.south = i * 1000, j * 1000, (i + nx) * 1000, (j + nz) * 1000

    def to_metres(self, lat, lon):
        """x to the east, z to the south of the middle of the city"""
        return (lon - self.lon) * self.metresPerLon, -(lat - self.lat) * self.metresPerLat

    def to_degrees(self, x, z):
        return self.lat - z / self.metresPerLat, self.lon + x / self.metresPerLon

    def contains(self, x, z):
        return self.west < x < self.east and self.north < z < self.south


def read_city(id):
    return City(id)

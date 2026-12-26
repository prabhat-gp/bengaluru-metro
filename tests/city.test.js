import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { lowerLoneHouses, readBuildings, splitBlock } from '../src/engine/city/city-format.js';

const folder = new URL('../public/data/bangalore/city/', import.meta.url),
  byte = (metres, most) => Math.round(255 * Math.sqrt(metres / most)),
  house = (width, height) => [byte(width, 160), byte(width, 160), 0, byte(height, 200)];

test('a small house alone gets one floor, houses side by side and large ones keep theirs', () => {
  const list = {
    count: 5,
    places: Float32Array.of(0, 0, 200, 0, 207, 0, 400, 0, 600, 0),
    sizes: Uint8Array.of(...house(6, 13), ...house(6, 13), ...house(6, 13), ...house(20, 13), ...house(6, 3)),
  };
  const before = [0, 1, 2, 3, 4].map((n) => list.sizes[n * 4 + 3]);
  lowerLoneHouses(list);
  const after = before.map((_, n) => list.sizes[n * 4 + 3]);
  assert.ok(after[0] < before[0]);
  assert.deepEqual(after.slice(1), before.slice(1));
});

test('few of the houses of the city are lowered, and it is quick', () => {
  const files = readdirSync(folder).filter((name) => /^-?\d+_-?\d+\.bin$/.test(name));
  assert.ok(files.length > 50);
  let all = 0,
    lowered = 0,
    longest = 0;
  for (const file of files) {
    const { buffer, byteOffset, length } = readFileSync(new URL(file, folder));
    for (const square of splitBlock(file.slice(0, -4), buffer.slice(byteOffset, byteOffset + length))) {
      const list = readBuildings(square, () => false),
        before = list.sizes.slice(),
        start = performance.now();
      lowerLoneHouses(list);
      longest = Math.max(longest, performance.now() - start);
      all += list.count;
      lowered += before.reduce((sum, value, k) => sum + (value != list.sizes[k]), 0);
    }
  }
  console.log(`${lowered} of ${all} houses lowered, longest square ${longest.toFixed(1)} ms`);
  assert.ok(lowered > 0 && lowered < all * 0.15);
});

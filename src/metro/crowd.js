// Who comes to a train, who gets off it, and the way each of them walks. Everything follows from the time alone, so it always fits the trains

const WALK = 1.25, // metres a second
  COLUMN_EVERY = 10, // metres, in a hall below the ground
  COLUMNS_OUT = 3.15, // from the edge of the platform
  ROOM = 0.66; // from the middle of a column
// how busy it is, by the hour
const BUSY = [0.1, 0, 0, 0, 0.1, 0.3, 0.45, 0.7, 1, 1, 0.8, 0.6, 0.55, 0.55, 0.55, 0.6, 0.75, 1, 1, 0.95, 0.75, 0.5, 0.35, 0.2];

const colours = (list) => list.split(' ').map((hex) => parseInt(hex, 16)),
  SHIRTS = colours('e8e6df bcd0e4 2c3f63 7d2430 dfe3e6 55795f c9a23c 8d9096 2a2b30 a8552e 2f6d73 d6c7a8 6c7fa6 93394b'),
  KURTAS = colours('c2447a e0a93b 2f7f7a 8b2f45 4b5fa8 d8d3c4 b5562c 6d8f4e 7b4a8f'),
  SAREES = colours('b3245a d17b1f 1f7a5c 8e1f2b 3d4fa0 c8a72e 7a2f86 d3557a 2a8c97'),
  TROUSERS = colours('2b3a55 1f2024 6b5a41 4b4d52 34445f 23252b 8a7a5e'),
  SKINS = colours('8a5a3c 9c6a48 7a4d33 b07c56 6a4230'),
  TOPS = [SHIRTS, KURTAS, SAREES],
  SAREE = 2;

// always the same number, 0 to 1, for the same seed
const random = (seed) => {
  let n = Math.imul(seed ^ (seed >>> 15), 2246822519);
  n = Math.imul(n ^ (n >>> 13), 3266489917);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
const pick = (list, chance) => list[Math.floor(chance * list.length)];

/** Nobody walks through a column: a place on a platform below the ground, moved beside the column if it is in one */
export const besideColumn = ({ isBelow, isIsland, middle }, along, out) => {
  if (!isBelow || isIsland || Math.abs(out - COLUMNS_OUT) >= ROOM) return [along, out];
  const past = along - middle - Math.round((along - middle) / COLUMN_EVERY) * COLUMN_EVERY;
  if (Math.abs(past) >= ROOM) return [along, out];
  const aside = Math.sqrt(ROOM * ROOM - past * past);
  return [along, COLUMNS_OUT + (out < COLUMNS_OUT ? -aside : aside)];
};

const makeWalk = (points) => {
  const lengths = [0];
  for (let i = 1; i < points.length; i++)
    lengths.push(lengths[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  return { points, lengths, length: lengths.at(-1) };
};
const look = (seed) => {
  const kind = random(seed + 1),
    chance = random(seed + 2),
    wear = kind < 0.6 ? 0 : kind < 0.83 ? 1 : SAREE,
    hasBackpack = wear != SAREE && random(seed + 3) < 0.4;
  return {
    wear: wear + (hasBackpack ? 0.5 : 0),
    top: pick(TOPS[wear], chance),
    trousers: wear == SAREE ? pick(SAREES, chance) : pick(TROUSERS, random(seed + 4)),
    skin: pick(SKINS, random(seed + 5)),
    size: (wear ? 0.91 : 0.97) + random(seed + 6) * 0.11,
    speed: WALK * (0.88 + random(seed + 7) * 0.3),
    pose: random(seed + 8) * 6,
  };
};

/**
 * The people of one train at a platform (see people.js). Places are [metres along the platform, metres from its edge, height].
 * train: { arrival, isFirst, isLast }, number: which one of the day, before: when the train before it leaves, doors: metres along.
 */
export const makeCrowd = ({ station, lineIndex, direction, isBelow, isIsland, middle }, day, number, before, train, options) => {
  const { arrival, isFirst, isLast } = train,
    { doors, isInterchange, share } = options,
    people = [],
    crowdSeed = (station * 7919 + lineIndex * 104729 + (direction > 0 ? 31 : 0) + number * 15485863 + day * 6151) | 0,
    busy = BUSY[Math.floor(arrival / 3600) % 24] * (isInterchange ? 1.35 : 1) * (0.75 + 0.5 * random(crowdSeed)) * share,
    depth = isBelow ? (isIsland ? 3.6 : 5.2) : 4.3;
  // the stairs at either end: down on a viaduct, up in a hall below the ground
  const stairsAt = (side) =>
    isBelow
      ? { along: middle + side * 39.4, out: isIsland ? 4.2 : 4.8, end: middle + side * 46.4, height: 3.9 }
      : { along: side * 29, out: 3.5, end: side * 35.5, height: -2.9 };
  const nearColumn = (along) => {
    const past = (((along - middle + COLUMN_EVERY / 2) % COLUMN_EVERY) + COLUMN_EVERY) % COLUMN_EVERY;
    return Math.abs(past - COLUMN_EVERY / 2) < 0.8;
  };
  // most people stand near the middle
  const doorFor = (seed) => pick(doors, Math.min(0.999, (random(seed + 9) + random(seed + 17)) / 2));
  const placeToWait = (seed, door) => {
    const along = door + (random(seed + 10) - 0.5) * 3.4;
    let out = 1.25 + random(seed + 11) ** 1.4 * (depth - 1.6);
    if (isBelow && !isIsland && Math.abs(out - 3.15) < 0.75 && nearColumn(along)) out = 1.9;
    const isInStairs = Math.abs(Math.abs(along - middle) - (isBelow ? 43 : 32)) < 4.6 && out > 2;
    return [along, isInStairs ? 1.3 + random(seed + 12) * 0.6 : out];
  };

  const getsOn = (seed) => {
    const stairs = stairsAt(random(seed) < 0.5 ? -1 : 1),
      door = doorFor(seed),
      [along, out] = placeToWait(seed, door),
      from = Math.max(before ?? -Infinity, arrival - 620),
      atDoor = random(seed + 16) - 0.5;
    return {
      ...look(seed),
      comesAt: from + random(seed + 13) * Math.max(10, arrival - from - 14),
      walk: makeWalk([
        [stairs.end, stairs.out, stairs.height],
        [stairs.along, stairs.out, 0],
        [stairs.along + (along - stairs.along) * 0.12, Math.min(out + 0.5, stairs.out), 0],
        [along, out, 0],
      ]),
      facing: (random(seed + 14) - 0.5) * 1.5,
      // as soon as the first ones are out
      boardsAt: arrival + 4.6 + Math.abs(along - door) * 0.35 + out * 0.45 + random(seed + 15) * 5,
      boarding: makeWalk([
        [along, out, 0],
        [door + atDoor * 0.9, 0.55, 0],
        [door + atDoor * 0.7, -1.3, 0],
      ]),
    };
  };
  const getsOff = (seed) => {
    const door = doorFor(seed),
      side = Math.abs(door) > 12 ? Math.sign(door) : random(seed) < 0.5 ? -1 : 1,
      stairs = stairsAt(side),
      along = door + (random(seed + 16) - 0.5) * 0.8,
      out = 1.5 + random(seed + 11) * 1.7,
      way = stairs.along > along ? 1 : -1;
    return {
      ...look(seed),
      comesAt: arrival + 2.5 + random(seed + 13) * 3.6,
      walk: makeWalk([
        [along, -1.2, 0],
        [along, 0.7, 0],
        [along + way * 1.6, out, 0],
        [stairs.along - way * 2, out + (stairs.out - out) * 0.7, 0],
        [stairs.along, stairs.out, 0],
        [stairs.end, stairs.out, stairs.height],
      ]),
    };
  };
  if (!isLast) for (let i = 0; i < Math.round(36 * busy); i++) people.push(getsOn(Math.imul(crowdSeed + i * 32452843, 7) | 0));
  if (!isFirst)
    for (let i = 0; i < Math.round(26 * busy * (isLast ? 1.6 : 1)); i++)
      people.push(getsOff(Math.imul(crowdSeed + i * 49979687 + 5, 13) | 0));
  return people;
};

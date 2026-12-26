import { ARCHES, PIERS, makeBuilder } from '../../../src/engine/city/landmark-builder.js';

export const BUS_STAND = { x: -2223, z: -213 }; // the middle of the curved platforms
const ROOF = [0.6, 0.61, 0.6],
  EDGE = [0.07, 0.17, 0.3],
  FLOOR = [0.4, 0.385, 0.35],
  COLUMN = [0.55, 0.54, 0.5],
  HALL = [0.6, 0.55, 0.45],
  HEIGHT = 5.2, // metres, of the roofs over the platforms
  // the curved platforms: from the middle to their inner and outer edge
  CURVES = [
    [98, 105],
    [73, 80],
    [53, 60],
    [38, 44],
  ],
  PIECES = 30;
// the straight ones: west, north, east and south edge
const STRAIGHT = [
    [-2363, -218, -2075, -208], // the long walk along the city buses
    [-2312, -103, -2205, -84], // the buses to other towns
    [-2322, -174, -2311, -106],
    [-2235, -164, -2227, -116],
    [-2310, -114, -2228, -106],
    [-2143, -177, -2043, -162],
    [-2150, -160, -2136, -52],
  ],
  // and the halls: the same, then the height
  HALLS = [
    [-2319, -378, -2266, -352, 11],
    [-2351, 88, -2262, 105, 9],
    [-2078, -146, -2063, -75, 8],
    [-2007, -71, -1991, 8, 11],
  ];

/** Majestic, the bus stand in the middle of the city: curved platforms for the city buses, straight ones for all others */
export const makeMajestic = () => {
  const { moveTo, box, walls, finish } = makeBuilder();
  // the roof goes over the edge
  const addShelter = (outline, columns, roof = ROOF) => {
    walls(outline, 0, 0.25, FLOOR, {}, FLOOR);
    walls(outline, HEIGHT, 0.7, EDGE, {}, roof);
    for (const [x, z] of columns) box([0.4, HEIGHT, 0.4], [x, 0, z], COLUMN);
  };
  moveTo(BUS_STAND.x, BUS_STAND.z);
  for (const [inner, outer] of CURVES) {
    const at = (radius, share) => [-Math.cos(share * Math.PI) * radius, -Math.sin(share * Math.PI) * radius],
      // open at both ends, and in the middle, where people cross
      half = (from, to) => {
        const steps = Array.from({ length: PIECES / 2 + 1 }, (_, i) => from + ((to - from) * i) / (PIECES / 2));
        return [
          [...steps.map((share) => at(outer, share)), ...steps.toReversed().map((share) => at(inner, share))],
          steps.filter((_, i) => i % 2).map((share) => at((inner + outer) / 2, share)),
        ];
      };
    addShelter(...half(0.05, 0.485));
    addShelter(...half(0.515, 0.95));
  }
  moveTo(0, 0);
  for (const [west, north, east, south] of STRAIGHT) {
    const [width, depth] = [east - west, south - north],
      count = Math.floor(Math.max(width, depth) / 9),
      along = (i, from, to) => from + ((i + 0.5) / count) * (to - from),
      columns = Array.from({ length: count }, (_, i) =>
        width > depth ? [along(i, west, east), (north + south) / 2] : [(west + east) / 2, along(i, north, south)],
      );
    addShelter(
      [
        [west, north],
        [east, north],
        [east, south],
        [west, south],
      ],
      columns,
    );
  }
  for (const [west, north, east, south, height] of HALLS) {
    box([east - west, height, south - north], [(west + east) / 2, 0, (north + south) / 2], HALL, {
      wall: PIERS,
      bay: 3.4,
      storey: height / Math.round(height / 3.8),
    });
    box([east - west + 1, 0.6, south - north + 1], [(west + east) / 2, height, (north + south) / 2], EDGE, {}, ROOF);
  }
  // the round office of the city buses in the middle
  box([30, 9, 16], [-2223, 0, -230], HALL, { wall: ARCHES, bay: 3.4, storey: 4.5 });
  box([32, 0.7, 18], [-2223, 9, -230], EDGE, {}, ROOF);
  return finish();
};

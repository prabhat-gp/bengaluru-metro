/* The bridges to the planes, as they are on the map: from the terminal to the door. Metres, z is south */

// T1, on the north side
export const T1_BRIDGES = [
  [[12475, -24973], [12450, -24997], [12446, -24998]],
  [[12512, -24973], [12498, -24989], [12495, -24990]],
  [[12560, -24973], [12536, -24995], [12531, -24995]],
  [[12596.5, -24972], [12577, -24994], [12574, -24994]],
  [[12645.5, -24972], [12627, -24988], [12622, -24989]],
  [[12682, -24972], [12668, -24991], [12665, -24991]],
  [[12719, -24972], [12707, -25007], [12704, -25007]],
  [[12768, -24972], [12757, -24991], [12753, -24992]],
  [[12805, -24975], [12800, -24999], [12798, -24999]],
  [[12912, -24972], [12896, -24989], [12893, -24989]],
  [[12997, -24972], [12973, -24979], [12967, -24980]],
  [[13081, -24971], [13083, -24985], [13080, -24998]],
  [[13161, -24975], [13139, -24969], [13135, -24970]],
]; // prettier-ignore
// T2: those on the north side, and those on the east side, where the planes for long journeys stand
export const T2_NORTH_BRIDGES = [
  [[13377, -24887], [13359, -24887], [13354, -24887]],
  [[13453, -24888], [13433, -24886], [13428, -24886]],
  [[13540, -24884], [13517, -24883], [13511, -24883]],
  [[13643, -24881], [13622, -24878], [13617, -24878]],
  [[13721, -24884], [13701, -24884], [13696, -24884]],
]; // prettier-ignore
export const T2_EAST_BRIDGES = [
  [[13780, -24811], [13779, -24831], [13779, -24836]],
  [[13779, -24729], [13779, -24747], [13779, -24752]],
  [[13779, -24632], [13777, -24652], [13777, -24657]],
  [[13778, -24549], [13776, -24569], [13776, -24574]],
  [[13776, -24463], [13779, -24483], [13780, -24488]],
]; // prettier-ignore

/** The plane whose front door, on its left side, is where a bridge ends. size: against the plane for short journeys */
const planeAtDoor = (bridge, angle, size) => {
  const [x, z] = bridge.at(-1),
    [ahead, aside] = [14.1 * size, 1.95 * size],
    [cosine, sine] = [Math.cos(angle), Math.sin(angle)];
  // to the left of where it looks is north when it looks east
  return { x: x - cosine * ahead - sine * aside, z: z - sine * ahead + cosine * aside, angle, size };
};
const [SOUTH, WEST] = [Math.PI / 2, Math.PI];
export const PLANES = [
  ...T1_BRIDGES.map((bridge) => planeAtDoor(bridge, SOUTH, 1)),
  ...T2_NORTH_BRIDGES.map((bridge, i) => planeAtDoor(bridge, SOUTH, i % 2 ? 1 : 1.6)),
  ...T2_EAST_BRIDGES.map((bridge) => planeAtDoor(bridge, WEST, 1.6)),
];

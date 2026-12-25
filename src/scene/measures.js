// Metres
export const PIECE = 10, // lines are made of pieces of this length
  DECK = 10.5, // height of the track on a viaduct
  MOUTH = -6.4, // height of the track where a tunnel begins
  LANE = 2.08, // from the middle of a line to each track
  ISLAND = 3.66, // how much further apart the tracks are at a platform between them
  CAR = 21.6, // of a train, with the way to the next one
  HALF_HALL = 70; // from the middle of an underground station to its end

// What is drawn first. Solid things come before the ground and the sky, so nothing is painted that they hide. The ground has 0 to 7
export const ORDER = {
  TRAINS: -40,
  TRAINS_OVER_VEIL: 45,
  TITLE: 50,
  TRACKS: -30,
  RAILINGS: -16.5,
  BUILDINGS: -20,
  THINGS: -19,
  TREES: -18,
  VEHICLES: -17,
  BOARDS: -16,
  OPENING: -2,
  IN_OPENING: -1,
  GROUND_DEPTH: 7,
  SKY: 8,
  RAIN: 70,
};
export const OPENING = 128; // in the stencil, where the ground is open

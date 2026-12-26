// Comes before the shaders for buildings and what belongs to them. A building is a box, kept in 6 numbers

attribute vec2 aPlace;
attribute vec4 aSize; // width, depth, direction, height, each from 0 to 1
float width, depth, height, turnCosine, turnSine;
vec2 chance; // two random numbers for each building
bool isShed; // a wide and low one
bool isTiled; // with a sloping roof, close by
float roofChance;

void readBuilding() {
  width = aSize.x * aSize.x * 160.0;
  depth = aSize.y * aSize.y * 160.0;
  height = aSize.w * aSize.w * 200.0;
  float angle = aSize.z * 3.12932;
  turnCosine = cos(angle);
  turnSine = sin(angle);
  chance = vec2(random(aPlace * 0.37), random(aPlace.yx * 0.71 + 3.0));
  roofChance = random(aPlace * 0.53 + 1.0);
  isShed = width * depth > 650.0 && height < 12.0 && chance.y > 0.3;
  isTiled =
    !isShed && height < 13.0 && width * depth < 330.0 && min(width, depth) > 5.0 && roofChance > TILED.x && roofChance < TILED.y;
}

// from the directions of the building to those of the map, and back
vec3 turned(vec3 p) {
  return vec3(p.x * turnCosine - p.z * turnSine, p.y, p.x * turnSine + p.z * turnCosine);
}
vec2 turnedBack(vec2 p) {
  return vec2(p.x * turnCosine + p.y * turnSine, -p.x * turnSine + p.y * turnCosine);
}
vec2 signs(vec2 p) {
  return vec2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0);
}

#ifdef FAR
// the squares of 1 km that are there with all their buildings: the few large ones of the wide view are not drawn there
uniform sampler2D uDetailed;
bool isReplaced() {
  vec2 square = floor(aPlace / 1000.0) + vec2(FIRST_SQUARE) + 0.5;
  return texture2D(uDetailed, square / vec2(SQUARES)).r > 0.5;
}
#endif

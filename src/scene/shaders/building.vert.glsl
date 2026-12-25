// Only the two walls that face you and the roof are drawn

varying vec3 vWorld, vNormal;
varying vec2 vUv; // on a wall: windows along it, metres up. On the roof: metres from its middle
flat varying vec3 vLook; // picture of the wall, two random numbers
flat varying vec3 vTint;
flat varying vec4 vRoof; // half its width and depth, and where the sun comes from
flat varying float vFloors;

vec3 wallColour(float r) {
  if (r < 0.32) return vec3(0.94, 0.89, 0.78);
  if (r < 0.54) return vec3(0.96, 0.95, 0.92);
  if (r < 0.63) return vec3(0.95, 0.86, 0.62);
  if (r < 0.7) return vec3(0.93, 0.75, 0.6);
  if (r < 0.76) return vec3(0.79, 0.87, 0.72);
  if (r < 0.82) return vec3(0.75, 0.84, 0.9);
  if (r < 0.88) return vec3(0.91, 0.73, 0.7);
  if (r < 0.95) return vec3(0.74, 0.74, 0.72);
  return vec3(0.76, 0.44, 0.31);
}
vec3 roofColour(float r) {
  if (r < 0.8) return vec3(0.84, 0.82, 0.785) * (0.66 + r * 0.52);
  if (r < 0.865) return vec3(0.64, 0.44, 0.36);
  if (r < 0.895) return vec3(0.5, 0.62, 0.71);
  if (r < 0.91) return vec3(0.52, 0.6, 0.53);
  return vec3(1.06, 1.055, 1.03);
}
vec3 shedRoofColour(float r) {
  if (r < 0.62) return vec3(0.88, 0.9, 0.91);
  if (r < 0.82) return vec3(0.62, 0.71, 0.78);
  return vec3(0.6, 0.47, 0.41);
}
// the pictures in textures/facades.js: 0 to 3 are homes, 4 and 5 flats, 6 to 8 offices, 10 a shed
float wallPicture(float r) {
  if (isShed) return 10.0;
  if (width * depth > 1500.0 && height > 13.0) return r < 0.34 ? 6.0 : r < 0.46 ? 7.0 : r < 0.56 ? 8.0 : r < 0.8 ? 4.0 : 3.0;
  if (height < 15.0) return floor(r * 3.999);
  if (height < 30.0) return r < 0.28 ? 3.0 : r < 0.66 ? 4.0 : r < 0.82 ? 6.0 : r < 0.94 ? 5.0 : 7.0;
  return r < 0.36
    ? 5.0
    : r < 0.62
      ? 4.0
      : r < 0.78
        ? 7.0
        : r < 0.9
          ? 8.0
          : 6.0;
}

void main() {
  #ifdef FAR
  if (isReplaced()) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  #endif
  readBuilding();
  vec2 facing = signs(turnedBack(uCamera.xz - aPlace));
  vec3 side = vec3(facing.x, 1.0, facing.y),
    p = position * vec3(width, height, depth) * side;
  vWorld = vec3(aPlace.x, 0.0, aPlace.y) + turned(p);
  vNormal = turned(normal * side);

  float picture = wallPicture(chance.x);
  vLook = vec3(picture, chance);
  vFloors = max(1.0, floor((height - 0.7) / 3.2 + 0.5));
  vRoof = vec4(width * 0.5, depth * 0.5, turnedBack(uSunDirection.xz) / max(uSunDirection.y, 0.2));
  if (normal.y > 0.5) {
    bool isPlain = height > 16.0 || width * depth > 400.0;
    vUv = p.xz;
    vTint = isShed
      ? shedRoofColour(roofChance)
      : isTiled
        ? vec3(0.64, 0.36, 0.25)
        : roofColour(isPlain ? roofChance * 0.74 : roofChance);
  } else {
    bool isSide = normal.x > 0.5;
    float along = (isSide ? position.z : position.x) + 0.5,
      windows = max(1.0, floor((isSide ? depth : width) / 3.3 + 0.5));
    bool isOffice = picture > 4.5 && picture < 9.5;
    vUv = vec2(along * windows + floor(chance.x * 61.0), p.y);
    vTint = wallColour(chance.y);
    if (isOffice) vTint = mix(vec3(0.93, 0.93, 0.91), vTint, 0.25);
    vTint *= 0.76 + 0.24 * chance.x;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}

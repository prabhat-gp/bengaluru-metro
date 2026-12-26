// Only the two walls that face you and the roof are drawn

varying vec3 vWorld, vNormal;
varying vec2 vUv; // on a wall: windows along it, metres up. On the roof: metres from its middle
flat varying vec3 vLook; // picture of the wall, two random numbers
flat varying vec3 vTint;
flat varying vec4 vRoof; // half its width and depth, and where the sun comes from
flat varying float vFloors;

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
    vUv = p.xz;
    vTint = roofPaint();
  } else {
    bool isSide = normal.x > 0.5;
    // from left to right for who stands in front of it, or its signs would be mirrored
    float along = 0.5 + side.x * side.z * (isSide ? -position.z : position.x),
      windows = max(1.0, floor((isSide ? depth : width) / 3.3 + 0.5));
    vUv = vec2(along * windows + floor(chance.x * 61.0), p.y);
    vTint = paintOf(picture);
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}

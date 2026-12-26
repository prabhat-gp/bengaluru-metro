// The shadow of a box on the ground has six corners. position: which corner, and 1 where it comes from the roof

varying vec3 vWorld;

void main() {
  #ifdef FAR
  if (isReplaced()) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  #endif
  readBuilding();
  vec2 falls = turnedBack(-uSunDirection.xz / uSunDirection.y),
    p = position.xy * signs(falls) * vec2(width, depth) * 0.5 + falls * height * position.z;
  vWorld = vec3(aPlace.x, 0.0, aPlace.y) + turned(vec3(p.x, 0.0, p.y));
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  hideFromBelow();
}

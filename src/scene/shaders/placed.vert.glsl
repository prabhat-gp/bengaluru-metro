// copies of one model: x, height and z of each, its direction and its line. Points far below stand on the ground
uniform vec3 uLineColours[LINES];
attribute vec4 aColour;
attribute vec4 aPlace;
attribute vec4 aDirection;
varying vec3 vWorld, vNormal, vColour;
varying float vGlow;
#ifdef STATION
varying vec3 vPoint;
attribute float aRoof; // 1 for what the roof is made of
uniform vec3 uOpenRoof; // x, z and radius of where it is taken off

// Leaves out what is taken off: such points all come to lie in one line, or inside the platform. A shader that discards would be
// simpler, but costs far more: everything behind is computed too
vec3 without(vec3 point) {
  bool isOpen = distance(vWorld.xz, uOpenRoof.xy) < uOpenRoof.z;
  if (isOpen && point.y > 4.1) return vec3(point.x, 4.1, mix(point.z, 8.45, aRoof));
  // where one platform serves two lines there is no wall
  if (aPlace.w * point.z > 8.2 && point.y > 1.06 && point.y < 3.2) return vec3(point.x, 0.9, aPlace.w * 8.2);
  return point;
}
#endif

vec3 inTheWorld(vec3 point) {
  return vec3(
    aPlace.x + point.x * aDirection.x - point.z * aDirection.y,
    point.y < -40.0
      ? 0.0
      : point.y + aPlace.y,
    aPlace.z + point.x * aDirection.y + point.z * aDirection.x
  );
}

void main() {
  vec3 point = position;
  vWorld = inTheWorld(point);
  vNormal = vec3(normal.x * aDirection.x - normal.z * aDirection.y, normal.y, normal.x * aDirection.y + normal.z * aDirection.x);
  vec3 lineColour = uLineColours[int(aDirection.z + 0.5)];
  vColour = aColour.r < 0.0 ? mix(lineColour, vec3(0.18), 0.34) * 0.7 : aColour.rgb;
  vGlow = aColour.a;
  #ifdef STATION
  vPoint = point;
  vWorld = inTheWorld(without(point));
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}

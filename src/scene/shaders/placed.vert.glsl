// copies of one model: x, height and z of each, its direction and its line. Points far below stand on the ground
uniform vec3 uLineColours[LINES];
attribute vec4 aColour;
attribute vec4 aPlace;
attribute vec4 aDirection;
varying vec3 vWorld, vNormal, vColour;
varying float vGlow;
#ifdef STATION
varying vec3 vPoint;
varying float vOpenSide;
#endif

void main() {
  vec3 point = position;
  vWorld = vec3(
    aPlace.x + point.x * aDirection.x - point.z * aDirection.y,
    point.y < -40.0
      ? 0.0
      : point.y + aPlace.y,
    aPlace.z + point.x * aDirection.y + point.z * aDirection.x
  );
  vNormal = vec3(normal.x * aDirection.x - normal.z * aDirection.y, normal.y, normal.x * aDirection.y + normal.z * aDirection.x);
  vec3 lineColour = uLineColours[int(aDirection.z + 0.5)];
  vColour = aColour.r < 0.0 ? mix(lineColour, vec3(0.18), 0.34) * 0.7 : aColour.rgb;
  vGlow = aColour.a;
  #ifdef STATION
  vPoint = point;
  vOpenSide = aPlace.w;
  #endif
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}

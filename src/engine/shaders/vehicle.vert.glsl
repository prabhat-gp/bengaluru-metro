attribute vec4 aColour; // and how much it glows. Red below 0 means the paint of this vehicle
attribute vec3 aSheet; // where in the painted sides, and in which of them. Below 0 where nothing is painted
varying vec3 vWorld, vNormal, vColour, vSheet;
varying float vGlow, vRests;

void main() {
  float centimetres = fract(instanceMatrix[3].y * 10.0 + 0.0005) * 0.1; // see traffic.js
  vec3 p = position;
  // people: the legs swing as they go
  if (aColour.a < 0.0 && centimetres > 0.025) {
    float stride = sin((instanceMatrix[3].x + instanceMatrix[3].z) * 4.4);
    p.x += (0.86 - p.y) * 0.42 * stride * (aColour.a < -1.5 ? -1.0 : 1.0);
  }
  vec4 point = instanceMatrix * vec4(p, 1.0);
  vWorld = point.xyz;
  vNormal = mat3(instanceMatrix) * normal;
  vColour = aColour.r < 0.0 ? instanceColor : aColour.rgb;
  vRests = centimetres < 0.025 ? 1.0 : 0.0; // see traffic.js
  vGlow = max(aColour.a, 0.0);
  vSheet = aSheet;
  // where a bus goes: one of several boards
  if (vGlow > 0.7 && aSheet.x >= 0.0) vSheet.y += floor(fract(dot(instanceColor, vec3(91.7, 53.3, 27.1))) * BOARDS) / 16.0;
  gl_Position = projectionMatrix * viewMatrix * point;
}

attribute vec4 aColour;
varying vec3 vWorld, vNormal, vColour;
varying float vGlow, vStairs;

void main() {
  vec4 point = instanceMatrix * vec4(position, 1.0);
  vWorld = point.xyz;
  vNormal = mat3(instanceMatrix) * normal;
  vColour = aColour.rgb;
  vGlow = aColour.a;
  vStairs = step(0.6, abs(instanceMatrix[0][1])) * step(position.y, 0.3);
  gl_Position = projectionMatrix * viewMatrix * point;
}

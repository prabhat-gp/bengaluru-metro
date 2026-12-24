attribute vec4 aColour; // and how much it glows. Red below 0 means the paint of this vehicle
varying vec3 vWorld, vNormal, vColour;
varying float vGlow;

void main() {
  vec4 point = instanceMatrix * vec4(position, 1.0);
  vWorld = point.xyz;
  vNormal = mat3(instanceMatrix) * normal;
  vColour = aColour.r < 0.0 ? instanceColor : aColour.rgb;
  vGlow = aColour.a;
  gl_Position = projectionMatrix * viewMatrix * point;
}

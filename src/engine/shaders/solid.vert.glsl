attribute vec4 aColour; // and how much it glows
varying vec3 vWorld, vNormal, vColour;
varying float vGlow;

void main() {
  vWorld = position;
  vNormal = normal;
  vColour = aColour.rgb;
  vGlow = aColour.a;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}

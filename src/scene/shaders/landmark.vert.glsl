attribute vec4 aColour; // and the kind of wall
attribute vec2 aWindows;
varying vec3 vWorld, vNormal, vColour;
varying vec2 vUv; // windows along the wall and up
flat varying int vWall;

void main() {
  vWorld = position;
  vNormal = normal;
  vColour = aColour.rgb;
  vWall = int(aColour.a + 0.5);
  vUv = aWindows;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}

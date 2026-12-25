attribute vec3 aColour;
varying vec3 vWorld, vNormal, vColour;

void main() {
  vWorld = position;
  vNormal = normal;
  vColour = aColour;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}

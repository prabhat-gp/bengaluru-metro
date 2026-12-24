attribute vec4 aMark;
uniform float uPixelRatio;
varying vec4 vMark;
varying float vRadius;

void main() {
  vMark = aMark;
  vRadius = aMark.w;
  gl_PointSize = (aMark.w * 2.0 + 3.0) * uPixelRatio;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}

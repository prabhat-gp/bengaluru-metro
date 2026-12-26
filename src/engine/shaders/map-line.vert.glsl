// Roads, rivers and runways as lines, never thinner than on a map. With EDGE only their outline

attribute vec2 aAcross;
attribute float aKind;
uniform vec2 uWidths[KINDS]; // in metres, and on the map in pixels
uniform vec3 uInks[KINDS];
uniform float uPixel, uZoom;
varying vec3 vWorld;
varying float vAway;
flat varying float vKind;
flat varying vec3 vInk;

void main() {
  int kind = int(aKind + 0.5);
  vWorld = vec3(position.x, 0.0, position.y);
  vAway = distance(vWorld, uCamera);
  float pixel = vAway * uPixel,
    pixels = uWidths[kind].y;
  #ifdef EDGE
  float real = 0.0,
    drawn = pixel * (pixels * (1.0 + uZoom * 1.5) * 0.5 + 0.8);
  #else
  float real = max(uWidths[kind].x * 0.5, pixel * pixels * 0.42),
    drawn = pixel * pixels * (1.0 + uZoom * 1.5) * 0.5;
  #endif
  vWorld.xz += aAcross * mix(real, drawn, uMap);
  vKind = aKind;
  vInk = uInks[kind];
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  hideFromBelow();
}

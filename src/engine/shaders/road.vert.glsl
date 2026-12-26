attribute vec4 aRoad; // centimetres aside, decimetres along, half its width in centimetres, class: 0 is the largest, 10 more with traffic both ways
varying vec3 vWorld;
varying vec4 vRoad; // the same in metres

void main() {
  vWorld = vec3(position.x, 0.0, position.y);
  vRoad = aRoad * vec4(0.01, 0.1, 0.01, 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  hideFromBelow();
}

attribute vec4 aPath; // metres aside, metres along, half its width, kind
varying vec3 vWorld;
varying vec3 vPath;
flat varying float vKind;

void main() {
  vWorld = vec3(position.x, 0.0, position.y);
  vPath = aPath.xyz;
  vKind = aPath.w;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  hideFromBelow();
}

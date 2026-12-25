varying vec2 vOutside; // metres from the walls, below 0 inside
varying vec3 vWorld;

void main() {
  readBuilding();
  vec2 p = position.xy * (vec2(width, depth) * 0.5 + 4.0);
  vOutside = abs(p) - vec2(width, depth) * 0.5;
  vWorld = vec3(aPlace.x, 0.0, aPlace.y) + turned(vec3(p.x, 0.0, p.y));
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  hideFromBelow();
}

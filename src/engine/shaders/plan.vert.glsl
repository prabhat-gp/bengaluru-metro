// A house from above: how high it is becomes its colour, and the higher one wins
uniform vec4 uPlanArea;
varying float vHeight;

void main() {
  readBuilding();
  vec3 p = turned(vec3(position.x * width, 0.0, position.y * depth));
  vec2 place = (aPlace + p.xz - uPlanArea.xy) / uPlanArea.z;
  vHeight = min(height / 64.0, 1.0);
  gl_Position = vec4(place * 2.0 - 1.0, 1.0 - 2.0 * vHeight * 0.99, 1.0);
}

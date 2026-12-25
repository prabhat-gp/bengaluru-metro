// Comes before the shaders for trees and their shadows. The kinds are defined from outside

attribute vec2 aPlace;
attribute vec4 aTree; // kind, height and a random number, each from 0 to 1

float kindOfTree() {
  return floor(aTree.x * 255.0 + 0.5);
}
float heightOfTree() {
  return aTree.y * 25.5 * (1.0 - smoothstep(0.3, 0.95, uMap));
}
// compared with its height
float widthOfTree(float kind) {
  if (kind == UMBRELLA) return 1.55;
  if (kind == TALL) return 0.62;
  if (kind == PALM) return 0.98;
  if (kind == RED) return 1.4;
  if (kind == PINK) return 1.15;
  if (kind == BUSH) return 1.7;
  return 1.08;
}
// where a point of a tree is in the picture of all eight, which has two rows of four
vec2 pictureOf(float number, float x, float y) {
  float row = number > 3.5 ? 0.0 : 1.0;
  return vec2((x + mod(number, 4.0)) * 0.25, (y + row) * 0.5);
}

varying vec2 vUv;
varying vec3 vWorld;

// the tree as the sun sees it, laid on the ground
void main() {
  float kind = kindOfTree(),
    chance = aTree.z,
    height = heightOfTree() * 1.08;
  bool isOther = kind == 0.0 && chance > 0.66;
  vUv = pictureOf(isOther ? 7.0 : kind, position.x * (chance > 0.5 ? -1.0 : 1.0) + 0.5, position.y);
  vec2 falls = -uSunDirection.xz / uSunDirection.y,
    direction = normalize(falls),
    p =
      aPlace +
      direction * position.y * height * max(length(falls), 0.55) +
      vec2(-direction.y, direction.x) * position.x * height * widthOfTree(kind);
  vWorld = vec3(p.x, 0.0, p.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  hideFromBelow();
}

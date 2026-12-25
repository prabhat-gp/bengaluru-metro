varying vec2 vUv;
varying vec3 vWorld;

void main() {
  float kind = kindOfTree(),
    height = heightOfTree();
  vUv = position.xy - vec2(0.0, 0.5);
  vec2 falls = -uSunDirection.xz / uSunDirection.y,
    direction = normalize(falls),
    middle = aPlace + falls * height * (kind == BUSH ? 0.2 : 0.62),
    p =
      middle +
      direction * vUv.y * height * (0.7 + 0.5 * length(falls)) +
      vec2(-direction.y, direction.x) * vUv.x * height * widthOfTree(kind) * 0.95;
  vWorld = vec3(p.x, 0.0, p.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  hideFromBelow();
}

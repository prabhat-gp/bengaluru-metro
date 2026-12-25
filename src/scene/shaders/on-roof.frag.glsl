varying vec3 vWorld, vNormal, vColour;
varying float vTiles;

void main() {
  vec3 base = vColour * (0.8 + 0.35 * fractalNoise(vWorld.xz * 0.3 + vWorld.y));
  if (vTiles > -0.5) {
    float blur = fwidth(vTiles) + 0.01,
      row = fract(vTiles / 0.42);
    base *= 1.0 - 0.42 * smoothstep(0.62, 1.0, row) * min(1.0, 0.16 / blur);
    base *= 0.82 + 0.36 * random(floor(vec2(dot(vWorld.xz, vec2(vNormal.z, -vNormal.x)) * 1.1, vTiles / 0.42)));
  }
  gl_FragColor = vec4(finish(lit(base, normalize(vNormal), 0.85, sunOn(vWorld, normalize(vNormal))), vWorld), 1.0);
}

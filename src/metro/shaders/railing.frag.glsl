varying vec3 vWorld;
varying vec2 vUv;

// Posts and four rails. From far away they get thinner and not broken
void main() {
  float up = vUv.y - 1.04,
    blurX = fwidth(vUv.x) * 0.75 + 0.002,
    blurY = fwidth(vUv.y) * 0.75 + 0.002,
    toPost = abs(fract(vUv.x / 2.0) - 0.5) * 2.0,
    toRail = min(min(abs(up - 0.26), abs(up - 0.48)), min(abs(up - 0.7), abs(up - 0.94)));
  float post = (1.0 - smoothstep(0.035 - blurX, 0.035 + blurX, 1.0 - toPost)) * min(1.0, 0.07 / blurX),
    rail = (1.0 - smoothstep(0.024 - blurY, 0.024 + blurY, toRail)) * min(1.0, 0.048 / blurY),
    opacity = max(post, rail);
  if (opacity < 0.06) discard;
  vec3 steel = vec3(0.2, 0.205, 0.215) * (0.78 + 0.4 * fractalNoise(vWorld.xz * 0.16)),
    colour = lit(steel, vec3(0.0, 0.7, 0.0), 0.95, 1.0) + vec3(1.0, 0.76, 0.46) * uNight * 0.24 * steel;
  gl_FragColor = vec4(finish(colour, vWorld), opacity);
}

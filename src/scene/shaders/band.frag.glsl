varying float vSide, vAlong;
uniform vec3 uColour;
uniform float uOpacity, uKind, uWidth;

void main() {
  float fromMiddle = abs(vSide) * uWidth,
    inner = uWidth - 1.6;
  if (uKind > 0.5 && uKind < 1.5 && fract(vAlong / 520.0) > 0.62) discard;
  vec3 colour = pow(uColour, vec3(0.4545));
  colour = mix(colour, vec3(1.0), (1.0 - smoothstep(0.0, uWidth * 0.4, fromMiddle)) * 0.16);
  if (uKind > 1.5) {
    float pulse = fract(vAlong / 1500.0 - uTime * 0.55);
    colour = mix(colour, vec3(1.0), smoothstep(0.8, 0.99, pulse) * step(fromMiddle, inner) * 0.75);
  }
  colour = mix(
    colour,
    uKind > 1.5
      ? vec3(1.0)
      : mix(vec3(0.05, 0.05, 0.07), vec3(1.0), uMap),
    smoothstep(inner - 0.4, inner + 0.4, fromMiddle) * (uKind > 1.5 ? 1.0 : mix(0.6, 0.95, uMap))
  );
  gl_FragColor = vec4(colour, uOpacity * (1.0 - smoothstep(uWidth - 0.9, uWidth, fromMiddle)));
}

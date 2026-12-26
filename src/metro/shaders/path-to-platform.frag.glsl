// arrows from one platform to another
varying float vSide, vAlong;
uniform float uOpacity, uWidth;

void main() {
  float fromMiddle = abs(vSide) * uWidth,
    arrow = fract((vAlong + abs(vSide) * 1.5) / 5.5 - uTime * 0.4);
  vec3 colour = mix(
    vec3(1.0),
    vec3(0.12, 0.36, 0.86),
    smoothstep(0.0, 0.06, arrow) * smoothstep(0.3, 0.24, arrow) * step(fromMiddle, uWidth - 3.0)
  );
  colour = mix(colour, vec3(0.05, 0.05, 0.06), smoothstep(uWidth - 2.6, uWidth - 1.9, fromMiddle));
  gl_FragColor = vec4(colour, uOpacity * (1.0 - smoothstep(uWidth - 0.9, uWidth, fromMiddle)));
}

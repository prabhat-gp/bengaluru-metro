// a blue line for a bus or an auto, in pieces where the road is not known
varying float vSide, vAlong;
uniform float uOpacity, uWidth, uDotSpacing, uKind;

void main() {
  float fromMiddle = abs(vSide) * uWidth,
    pulse = fract(vAlong / (uDotSpacing * 11.0) - uTime * 0.28);
  if (uKind > 0.5 && fract(vAlong / (uDotSpacing * 1.7)) > 0.62) discard;
  vec3 colour = mix(vec3(0.18, 0.49, 0.965), vec3(1.0), smoothstep(0.84, 0.99, pulse) * 0.6);
  colour = mix(colour, vec3(1.0), smoothstep(uWidth - 2.3, uWidth - 1.5, fromMiddle));
  gl_FragColor = vec4(colour, uOpacity * (1.0 - smoothstep(uWidth - 0.9, uWidth, fromMiddle)));
}

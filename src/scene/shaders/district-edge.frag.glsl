varying float vSide, vAlong;
uniform float uOpacity, uWidth;

void main() {
  float fromMiddle = abs(vSide) * uWidth;
  float core = 1.0 - smoothstep(0.55, 1.35, fromMiddle),
    glow = pow(1.0 - min(fromMiddle / uWidth, 1.0), 2.0) * 0.26;
  gl_FragColor = vec4(mix(vec3(1.0), vec3(0.44, 0.51, 0.6), uMap), uOpacity * max(core * 0.92, glow));
}

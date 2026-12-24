varying vec4 vMark;
varying float vRadius;

void main() {
  float fromMiddle = length(gl_PointCoord - 0.5) * (vRadius * 2.0 + 3.0);
  float opacity = 1.0 - smoothstep(vRadius - 0.6, vRadius + 0.5, fromMiddle);
  vec3 colour = mix(vec3(1.0), vMark.rgb, smoothstep(vRadius * 0.52, vRadius * 0.52 + 0.9, fromMiddle));
  gl_FragColor = vec4(colour, opacity);
}

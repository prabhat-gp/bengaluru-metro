// dots that move the way you walk
varying float vSide, vAlong;
uniform float uOpacity, uWidth, uDotSpacing;

void main() {
  float along = (fract(vAlong / uDotSpacing - uTime * 0.9) - 0.5) * 17.0;
  float fromDot = length(vec2(along, vSide * uWidth));
  if (fromDot > 5.5) discard;
  vec3 colour = mix(vec3(1.0), vec3(0.05, 0.07, 0.12), smoothstep(3.1, 3.9, fromDot));
  gl_FragColor = vec4(colour, uOpacity * (1.0 - smoothstep(4.6, 5.4, fromDot)) * min(1.0, vAlong * 0.2));
}

uniform sampler2D uPicture;
varying vec2 vUv;
varying vec3 vWorld;

void main() {
  if (!gl_FrontFacing) discard;
  vec3 colour = texture2D(uPicture, vUv).rgb;
  colour = toneMap(colour * colour * 1.5 * exp(-distance(vWorld, uCamera) / 420.0));
  gl_FragColor = vec4(fadeCut(colour, vWorld, 95.0, 210.0), 1.0);
}

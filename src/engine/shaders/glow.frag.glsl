varying vec2 vAt;
varying vec3 vColour, vWorld;
varying float vIsBeam;

void main() {
  float r = length(vAt),
    round = pow(max(1.0 - r, 0.0), 3.0) + 0.9 * exp(-r * r * 90.0),
    along = (vAt.y + 1.0) * 0.5,
    beam = pow(1.0 - along, 1.6) * smoothstep(0.0, 0.06, along) * exp(-vAt.x * vAt.x * 3.2) * 0.75,
    strength = mix(round, beam, vIsBeam) * (0.12 + 0.88 * uNight) * mix(1.0, uNight, vIsBeam);
  gl_FragColor = vec4(vColour * strength * exp(-distance(vWorld, uCamera) / 2600.0), 1.0);
}

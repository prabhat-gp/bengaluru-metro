varying vec2 vPlace;
varying vec3 vColour;
varying float vOpacity, vIsMine;

void main() {
  float edge = length(max(abs(vPlace) - vec2(5.4, 0.0), 0.0)) - 4.9;
  vec3 body = vColour * 0.9;
  float bright = dot(body, vec3(0.3, 0.59, 0.11)),
    tip = (6.6 - vPlace.x) * 0.62 - abs(vPlace.y),
    arrow = smoothstep(-0.5, 0.5, tip) * smoothstep(1.5, 2.3, vPlace.x);
  vec3 colour = mix(
    vec3(1.0),
    mix(body, bright > 0.58 ? vec3(0.1, 0.1, 0.13) : vec3(1.0), arrow),
    1.0 - smoothstep(-2.0, -1.2, edge)
  );
  colour = mix(colour, vec3(0.1, 0.11, 0.15), smoothstep(-0.7, 0.1, edge) * 0.75);
  float inside = 1.0 - smoothstep(-0.2, 0.7, edge),
    shade = (1.0 - smoothstep(-2.4, 1.6, edge - 1.4)) * 0.26;
  vec4 result = vec4(mix(vec3(0.0), colour, inside), max(inside, shade));
  if (vIsMine > 0.5) {
    float away = length(vPlace),
      wave = fract(uTime * 0.5),
      ring = (1.0 - smoothstep(1.0, 1.9, abs(away - (12.0 + 13.0 * wave)))) * (1.0 - wave);
    vec3 ringColour = mix(mix(vColour, vec3(1.0), 0.75), vColour * 0.85, uMap);
    result = vec4(mix(ringColour, result.rgb, inside), max(result.a, ring * 0.95));
  }
  gl_FragColor = vec4(result.rgb, result.a * vOpacity);
}

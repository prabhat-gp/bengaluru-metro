// A little sharper, least where there is much contrast already, then a little more contrast and colour
uniform sampler2D uPicture;
uniform float uMap, uNight, uSharpen;

vec3 at(ivec2 place) {
  return clamp(texelFetch(uPicture, clamp(place, ivec2(0), textureSize(uPicture, 0) - 1), 0).rgb, 0.0, 1.0);
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec3 c = at(p),
    a = at(p + ivec2(0, 1)),
    b = at(p + ivec2(1, 0)),
    d = at(p - ivec2(0, 1)),
    e = at(p - ivec2(1, 0)),
    low = min(c, min(min(a, b), min(d, e))),
    high = max(c, max(max(a, b), max(d, e))),
    room = sqrt(clamp(min(low, 1.0 - high) / max(high, 0.001), 0.0, 1.0)),
    weight = -room / mix(8.0, 5.0, uSharpen);
  c = clamp((c + weight * (a + b + d + e)) / (1.0 + 4.0 * weight), 0.0, 1.0);
  float real = 1.0 - uMap;
  c = (c - 0.5) * (1.0 + 0.07 * real) + 0.5 + 0.012 * real;
  c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 1.0 + 0.08 * real * (1.0 - 0.5 * uNight));
  gl_FragColor = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0, 1.0);
}

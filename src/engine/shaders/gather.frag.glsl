// Puts a new picture together with those before it. What moves has 0 as its fourth value: there, and where it just was, only the new picture counts
uniform sampler2D uNow, uBefore;
uniform float uShare;

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec4 newest = texelFetch(uNow, at, 0),
    older = texelFetch(uBefore, at, 0);
  vec3 now = newest.rgb;
  if (uShare > 0.99) {
    gl_FragColor = newest;
    return;
  }
  vec3 low = now,
    high = now,
    middle = vec3(0.0);
  float rests = newest.a;
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++) {
      vec4 around = texelFetch(uNow, at + ivec2(x, y), 0);
      vec3 near = around.rgb;
      rests = min(rests, around.a);
      low = min(low, near);
      high = max(high, near);
      middle += near * (x == 0 && y == 0 ? 0.3 : x == 0 || y == 0 ? 0.125 : 0.05);
    }
  vec3 before = clamp(older.rgb, low - 0.035, high + 0.035);
  gl_FragColor = vec4(min(rests, older.a) < 0.9 ? middle : mix(before, now, uShare), rests);
}

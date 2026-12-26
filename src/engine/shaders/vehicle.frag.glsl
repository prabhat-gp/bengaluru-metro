uniform highp sampler2DArray uSheets;
varying vec3 vWorld, vNormal, vColour, vSheet;
varying float vGlow, vRests;

void main() {
  vec3 n = normalize(vNormal),
    sight = normalize(vWorld - uCamera),
    ray = reflect(sight, n),
    base = vColour;
  // the picture: its fourth value is 0 where the paint shows, 0.5 where it has its own colour, 1 for glass
  vec4 sheet = texture(uSheets, vec3(vSheet.xy, floor(vSheet.z + 0.5)), -0.6);
  float isPainted = step(0.0, vSheet.x),
    glass = isPainted * smoothstep(0.62, 0.96, sheet.a);
  sheet.rgb *= sheet.rgb * (0.305 * sheet.rgb + 0.695); // from the screen to light
  base = mix(base, mix(vColour * sheet.rgb, sheet.rgb, smoothstep(0.12, 0.42, sheet.a)), isPainted);
  vec3 colour = lit(base, n, 0.9, sunOn(vWorld, n)),
    sky = mirroredSky(vec3(ray.x, abs(ray.y), ray.z));
  colour = mix(colour, sky, mix(0.05, 0.13, glass) + mix(0.36, 0.62, glass) * pow(1.0 - max(dot(-sight, n), 0.0), 4.0));
  // the sun as a small bright spot on paint and glass
  colour += uSunColour * pow(max(dot(ray, uSunDirection), 0.0), 220.0) * (0.35 + glass) * step(vGlow, 0.01);
  colour += base * vGlow * (0.15 + uNight * 2.6);
  colour += base * vec3(1.0, 0.72, 0.42) * uNight * (0.26 + 0.2 * n.y); // from the street lamps
  gl_FragColor = vec4(finish(colour, vWorld), vRests); // see gather.frag.glsl
}

varying vec3 vWorld;

void main() {
  vec3 sight = normalize(vWorld - uCamera);
  float waves = 0.13 * (1.0 - smoothstep(400.0, 6000.0, distance(vWorld, uCamera)));
  vec3 n = normalize(
    vec3(
      (noise(vWorld.xz * 0.11 + uTime * 0.3) - 0.5) * waves + (fractalNoise(vWorld.xz * 0.01) - 0.5) * 0.05,
      1.0,
      (noise(vWorld.xz * 0.14 - uTime * 0.27) - 0.5) * waves
    )
  );
  vec3 ray = reflect(sight, n);
  ray.y = abs(ray.y);
  float mirror = 0.04 + 0.96 * pow(1.0 - max(dot(-sight, n), 0.0), 4.0),
    weeds = WEEDS * smoothstep(0.5, 0.7, fractalNoise(vWorld.xz * 0.004));
  vec3 deep = WATER_TINT * mix(vec3(0.02, 0.042, 0.036), vec3(0.045, 0.075, 0.03), weeds) * (uSunColour * 0.6 + uSkyColour),
    colour = mix(deep, skyAt(ray), min(mirror + 0.12, 1.0));
  colour += uSunColour * pow(max(dot(ray, uSunDirection), 0.0), 160.0) * 1.4;
  vec3 ink = vec3(159.0, 207.0, 234.0) / 255.0;
  gl_FragColor = vec4(onPaper(finish(colour, vWorld), ink, vWorld), mix(0.94, 1.0, uMap));
}

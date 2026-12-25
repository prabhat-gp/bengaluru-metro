varying vec3 vWorld, vNormal, vColour;
varying float vGlow;

void main() {
  vec3 n = normalize(vNormal),
    sight = normalize(vWorld - uCamera),
    ray = reflect(sight, n),
    colour = lit(vColour, n, 0.9, 1.0);
  colour = mix(colour, skyAt(vec3(ray.x, abs(ray.y), ray.z)), 0.07 + 0.4 * pow(1.0 - max(dot(-sight, n), 0.0), 4.0));
  colour += vColour * vGlow * (0.15 + uNight * 2.6);
  gl_FragColor = vec4(finish(colour, vWorld), 1.0);
}

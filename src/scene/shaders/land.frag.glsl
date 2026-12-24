uniform sampler2D uLand; // red: how green it is there, green: how built-up
uniform vec3 uLandArea; // west and north edge, size in metres

void main() {
  vec2 p = (vWorld.xz - uLandArea.xy) / uLandArea.z,
    land = texture2D(uLand, vec2(p.x, 1.0 - p.y)).rg * inside(vec4(uLandArea.xy, uLandArea.zz), 6000.0);
  float green = smoothstep(0.14, 0.6, land.r) * 0.85;
  vec3 colour = earth(green, green * 0.45, land.g, distance(vWorld, uCamera)),
    ink = mix(vec3(239.0, 242.0, 226.0), vec3(236.0, 232.0, 224.0), smoothstep(0.05, 0.8, land.g));
  ink = mix(ink, vec3(211.0, 232.0, 194.0), green * 0.8) / 255.0;
  gl_FragColor = vec4(onPaper(finish(colour, vWorld), ink, vWorld), 1.0);
}

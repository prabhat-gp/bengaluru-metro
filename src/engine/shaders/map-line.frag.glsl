varying vec3 vWorld;
varying float vAway;
flat varying float vKind;
flat varying vec3 vInk;

void main() {
  #ifdef EDGE
  gl_FragColor = vec4(onPaper(vec3(0.5), vInk, vWorld), uMap);
  #else
  float isRoad = step(vKind, 6.5),
    isLarge = step(vKind, 1.5);
  vec3 light = groundLight(vec3(0.0, 10000.0, 0.0)),
    colour = isRoad > 0.5 ? vec3(0.085, 0.082, 0.08) : vKind < 7.5 ? vec3(0.035, 0.055, 0.05) : vec3(0.075, 0.076, 0.08);
  colour = colour * light + vec3(1.0, 0.6, 0.27) * uNight * isRoad * mix(0.3, 0.72, isLarge);
  colour = mix(colour, vec3(0.2, 0.19, 0.175) * light, isRoad * smoothstep(5000.0, 16000.0, vAway) * (1.0 - uNight));
  float ofRoad = mix(mix(0.2, 0.4, isLarge), mix(0.5, 0.85, isLarge), uNight) * smoothstep(900.0, 2600.0, vAway),
    ofOther = 0.85 * (1.0 - uNight * 0.5);
  gl_FragColor = vec4(onPaper(finish(colour, vWorld), vInk, vWorld), mix(mix(ofOther, ofRoad, isRoad), 1.0, uMap));
  #endif
}

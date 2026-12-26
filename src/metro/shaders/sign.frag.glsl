varying vec2 vUv;
varying vec3 vWorld;
uniform sampler2D uPicture;

void main() {
  vec3 colour = texture2D(uPicture, vUv).rgb;
  colour *= colour;
  gl_FragColor = vec4(
    finish(
      colour * ((uSunColour * 0.35 + uSkyColour * 0.55 + uHazeColour * 0.25) * uExposure * (1.0 - uNight) + uNight * 1.15),
      vWorld
    ),
    1.0
  );
}

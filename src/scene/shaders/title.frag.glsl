varying vec2 vPlace;
uniform sampler2D uPicture;
uniform float uShare;

void main() {
  gl_FragColor = texture2D(uPicture, vPlace) * uShare;
}

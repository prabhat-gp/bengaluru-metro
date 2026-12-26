varying vec3 vDirection;
uniform mat4 uInverseView;

void main() {
  vec4 point = uInverseView * vec4(position.xy, 1.0, 1.0);
  vDirection = point.xyz / point.w - uCamera;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}

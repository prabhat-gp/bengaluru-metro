// A soft light around a lamp, always facing you. A flat one lies on the track ahead of a train
attribute vec4 aLamp; // place, and how large
attribute vec4 aLook; // colour, and the direction it shines along the ground (below -9: a round glow)
varying vec2 vAt;
varying vec3 vColour, vWorld;
varying float vIsBeam;

void main() {
  vAt = position.xy;
  vIsBeam = step(-9.0, aLook.w);
  vec3 place = aLamp.xyz;
  if (vIsBeam > 0.5) {
    vec2 way = vec2(cos(aLook.w), sin(aLook.w));
    place.xz +=
      way * (position.y + 1.0) * 0.5 * aLamp.w + vec2(-way.y, way.x) * position.x * (1.2 + 2.6 * (position.y + 1.0) * 0.5);
  } else {
    vec3 sight = normalize(place - uCamera),
      right = normalize(vec3(-sight.z, 0.0, sight.x));
    place += (right * position.x + cross(right, sight) * position.y) * aLamp.w - sight * 0.6;
  }
  vColour = aLook.rgb;
  vWorld = place;
  gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
}

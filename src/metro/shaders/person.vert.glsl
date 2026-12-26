attribute vec2 aPart;
attribute vec4 aPlace, aStep;
attribute vec3 aColours;
varying vec3 vWorld, vNormal, vColour;
varying float vRests; // see gather.frag.glsl

vec3 unpack(float c) {
  return pow(vec3(floor(c / 65536.0), mod(floor(c / 256.0), 256.0), mod(c, 256.0)) / 255.0, vec3(2.2));
}
void main() {
  vec3 point = position,
    n = normal;
  float part = aPart.x,
    wear = floor(aStep.z + 0.01),
    pack = step(0.3, fract(aStep.z)),
    swing = sin(aStep.x) * aStep.y,
    angle = 0.0,
    joint = 0.0,
    hide = 0.0;
  if (part > 0.5 && part < 2.5) {
    float side = part < 1.5 ? 1.0 : -1.0;
    angle = side * swing * 0.39;
    joint = 0.9;
    if (point.y < 0.5) {
      float bend = -max(side * cos(aStep.x), 0.0) * 0.8 * aStep.y,
        bendCos = cos(bend),
        bendSin = sin(bend);
      point.y -= 0.47;
      point.xy = vec2(point.x * bendCos - point.y * bendSin, point.x * bendSin + point.y * bendCos);
      n.xy = vec2(n.x * bendCos - n.y * bendSin, n.x * bendSin + n.y * bendCos);
      point.y += 0.47;
    }
    hide = step(1.5, wear) * step(0.12, point.y);
  } else if (part > 2.5 && part < 4.5) {
    angle = (part < 3.5 ? -1.0 : 1.0) * swing * 0.33;
    joint = 1.38;
  } else if (part > 4.5 && part < 5.5) {
    hide = step(wear, 0.5);
    if (wear < 1.5) point.y = 1.0 - (1.0 - point.y) * 0.56;
    point.x *= 1.0 + aStep.y * 0.22 * step(point.y, 0.6);
  } else if (part > 5.5 && part < 6.5) hide = 1.0 - pack;
  else if (part > 6.5) hide = step(wear, 0.5);
  if (hide > 0.5) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  float cosine = cos(angle),
    sine = sin(angle);
  point.y -= joint;
  point.xy = vec2(point.x * cosine - point.y * sine, point.x * sine + point.y * cosine);
  n.xy = vec2(n.x * cosine - n.y * sine, n.x * sine + n.y * cosine);
  point.y += joint;
  point.y += abs(cos(aStep.x)) * aStep.y * 0.035;
  point *= aStep.w;
  cosine = cos(aPlace.w);
  sine = sin(aPlace.w);
  vWorld = aPlace.xyz + vec3(point.x * cosine + point.z * sine, point.y, -point.x * sine + point.z * cosine);
  vRests = aStep.y > 0.02 ? 0.0 : 1.0;
  vNormal = vec3(n.x * cosine + n.z * sine, n.y, -n.x * sine + n.z * cosine);
  vColour =
    aPart.y < 0.5
      ? unpack(aColours.x)
      : aPart.y < 1.5
        ? unpack(aColours.y)
        : aPart.y < 2.5
          ? unpack(aColours.z)
          : aPart.y < 3.5
            ? vec3(0.016, 0.013, 0.012)
            : vec3(0.035, 0.03, 0.028);
  vColour = mix(vec3(dot(vColour, vec3(0.33))), vColour, 0.74);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
}

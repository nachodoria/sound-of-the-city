// City markers in art pixels. state 0 idle (quiet 2x2 dot), 1 hovered (amber ring), 2 selected (pulsing coral ring)
attribute float state;
uniform vec3 uSun;
uniform float uTime;
uniform float uScale;
uniform float uZoom;  // the selected city shows a pin instead of a ring while zoomed in
varying float vState;
varying float vNight;
varying float vSize;
void main() {
  vState = state;
  vNight = step(dot(normalize(position), uSun), 0.0);
  float pulse = state > 1.5 ? floor(1.5 + sin(uTime * 5.0)) * 2.0 : 0.0;
  vSize = (state > 0.5 ? 11.0 + pulse : 2.0) * uScale;
  gl_PointSize = vSize;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  // hide markers on the far side and right at the rim
  if ((modelViewMatrix * vec4(position, 0.0)).z < 0.12) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  if (state > 1.5 && uZoom > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}

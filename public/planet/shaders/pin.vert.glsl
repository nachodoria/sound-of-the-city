// The map pin over the selected city, drawn as one point sprite in art pixels.
// The sprite is SZ x SZ pin pixels; the city sits at column CX, row BASE (rows count up from the bottom).
uniform float uScale;  // art pixels per pin pixel
uniform vec2 uRes;     // render target size in art pixels
uniform float uShow;   // 0 hidden .. 1 fully shown
varying float vSquash; // how round the ground ring looks: 1 seen from above, smaller toward the horizon
varying float vScale;
const float SZ = 40.0;
const float BASE = 10.0;
void main() {
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec3 nView = normalize((modelViewMatrix * vec4(position, 0.0)).xyz);
  vSquash = clamp(nView.z, 0.3, 1.0);
  vScale = uScale;
  // Snap so pin pixels line up exactly with art pixels, with the city in pin pixel (CX, BASE)
  vec2 px = floor((clip.xy / clip.w * 0.5 + 0.5) * uRes);
  vec2 centre = px + vec2(0.0, (SZ * 0.5 - BASE) * uScale);
  gl_PointSize = SZ * uScale;
  gl_Position = vec4(centre / uRes * 2.0 - 1.0, 0.0, 1.0);
  if (nView.z < 0.08 || uShow < 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}

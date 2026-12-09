precision highp float;
uniform float uTime;
uniform float uShow;
varying float vSquash;
varying float vScale;
#include <pp_common>
const float SZ = 40.0;
const float BASE = 10.0;
const float CX = 20.0;

// Map pin in pin pixels, tip at (0, 0): a round head on a pointed tail, 11 wide and 15 tall
bool inPin(vec2 q) {
  vec2 h = q - vec2(0.0, 9.5);
  if (dot(h, h) <= 28.1) return true;
  return q.y >= 0.0 && q.y < 9.5 && abs(q.x) <= q.y * 0.62 + 0.4;
}

void main() {
  vec2 cell = floor(vec2(gl_PointCoord.x, 1.0 - gl_PointCoord.y) * SZ); // row 0 at the bottom
  vec2 g = cell - vec2(CX, BASE);                                         // pin pixels from the city
  float dith = pp_bayer(gl_FragCoord.xy / vScale);

  // Bob up and down; when appearing, drop in from above
  float bob = floor(3.0 + (sin(uTime * 3.2) * 0.5 + 0.5) * 5.0 + 0.5);
  float drop = floor((1.0 - uShow) * (1.0 - uShow) * 7.0);
  float lift = bob + drop;

  // Pin
  if (dith < uShow) {
    vec2 q = g - vec2(0.0, lift);
    if (inPin(q)) {
      bool edge = !inPin(q + vec2(1, 0)) || !inPin(q - vec2(1, 0)) || !inPin(q + vec2(0, 1)) || !inPin(q - vec2(0, 1));
      vec2 h = q - vec2(0.0, 9.5);
      vec3 col = vec3(1.0, 0.42, 0.30);                                           // coral body
      if (q.x >= 2.0 || (q.y < 6.0 && q.x >= 1.0)) col = vec3(0.85, 0.27, 0.18);  // shaded side
      float r = length(h);
      if (h.x <= -1.0 && h.y >= 1.0 && r > 2.4 && r < 4.4) col = vec3(1.0, 0.72, 0.6); // highlight
      if (r < 2.0) col = vec3(1.0, 0.96, 0.84);                                   // centre dot
      if (edge) col = vec3(0.03, 0.05, 0.14);                                     // outline
      gl_FragColor = vec4(col, 1.0);
      return;
    }
  }

  // Ground: a dithered shadow that shrinks as the pin rises, and a ping ring spreading out
  vec2 e = vec2(g.x, g.y / vSquash);
  float rx = 4.2 - (lift - 3.0) * 0.2;
  if (uShow > 0.5 && length(vec2(g.x / rx, g.y / max(rx * 0.5 * vSquash, 1.2))) <= 1.0 && mod(cell.x + cell.y, 2.0) < 1.0) {
    gl_FragColor = vec4(0.02, 0.04, 0.12, 1.0);
    return;
  }
  float p = fract(uTime / 1.8);
  float ringR = 2.5 + p * 8.0;
  if (uShow > 0.5 && abs(length(e) - ringR) < 0.6 && dith < (1.0 - p) * 1.1) {
    gl_FragColor = vec4(1.0, 0.84, 0.36, 1.0);
    return;
  }
  discard;
}

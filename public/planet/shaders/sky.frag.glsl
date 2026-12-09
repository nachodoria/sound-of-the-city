precision highp float;
uniform vec2 uCenter;   // planet centre in render pixels
uniform float uRadius;  // planet radius in render pixels
uniform vec3 uSunView;  // sun direction in view space
uniform float uTime;
#include <pp_common>

void main() {
  vec2 f = gl_FragCoord.xy;
  vec2 uv = (f - uCenter) / uRadius;
  float d = length(uv);
  float dith = pp_bayer(f);
  vec3 col = vec3(0.02, 0.024, 0.06);

  // Stars: sparse, a few warm and green ones, gently twinkling
  float st = pp_hash(floor(f));
  if (st > 0.992) {
    float tw = 0.6 + 0.4 * sin(uTime * 2.0 + st * 900.0);
    vec3 sc = st > 0.998 ? vec3(1.0, 0.6, 0.35) : (st > 0.996 ? vec3(0.5, 1.0, 0.6) : vec3(0.85, 0.9, 1.0));
    col = mix(col, sc, tw * (st > 0.997 ? 1.0 : 0.55));
  }

  // Banded atmosphere, brighter on the sun side
  if (d >= 1.0 && d < 1.16) {
    float band = floor(((d - 1.0) / 0.16) * 5.0 + dith * 0.6) / 5.0;
    vec2 n = uv / d;
    float sunSide = clamp(dot(n, normalize(uSunView.xy + vec2(1e-4))) * 0.5 + 0.5, 0.0, 1.0);
    sunSide = mix(sunSide, 1.0, step(0.3, uSunView.z) * 0.6);
    float a = (1.0 - band) * mix(0.12, 1.0, sunSide);
    vec3 ac = mix(vec3(0.05, 0.16, 0.45), vec3(0.48, 0.78, 1.0), 1.0 - band);
    col = mix(col, ac, clamp(a * 1.05, 0.0, 1.0));
  }
  gl_FragColor = vec4(col, 1.0);
}

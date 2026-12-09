precision highp float;
uniform vec2 uCenter;   // planet centre in render pixels
uniform float uRadius;  // planet radius in render pixels
uniform vec3 uSunView;  // sun direction in view space
uniform float uTime;
uniform float uAtmo;    // atmosphere thickness, in planet radii
uniform float uBandPx;  // height of one atmosphere band, in render pixels
uniform float uZoom;    // 0 globe .. 1 zoomed in: bands go from dithered to clean steps
#include <pp_common>

// Light near the ground, deepening to space
vec3 atmoRamp(float t) {
  vec3 c = mix(vec3(0.82, 0.96, 1.0), vec3(0.47, 0.78, 1.0), smoothstep(0.0, 0.2, t));
  c = mix(c, vec3(0.20, 0.47, 0.92), smoothstep(0.2, 0.48, t));
  c = mix(c, vec3(0.08, 0.19, 0.56), smoothstep(0.48, 0.78, t));
  return mix(c, vec3(0.03, 0.05, 0.16), smoothstep(0.78, 1.0, t));
}

void main() {
  vec2 f = gl_FragCoord.xy;
  vec2 uv = (f - uCenter) / uRadius;
  float d = length(uv);
  float dith = pp_bayer(f);
  vec3 col = vec3(0.02, 0.024, 0.06);

  // Stars: sparse, a few warm and green ones, gently twinkling
  float st = pp_hash(floor(f));
  if (st > 0.9955) {
    float tw = 0.6 + 0.4 * sin(uTime * 2.0 + st * 900.0);
    vec3 sc = st > 0.9988 ? vec3(1.0, 0.6, 0.35) : (st > 0.9978 ? vec3(0.5, 1.0, 0.6) : vec3(0.85, 0.9, 1.0));
    col = mix(col, sc, tw * (st > 0.9983 ? 1.0 : 0.55));
  }

  // Banded atmosphere, brighter on the sun side. Bands have a fixed height in pixels,
  // so they slide outward smoothly while zooming instead of popping.
  float distPx = (d - 1.0) * uRadius, thick = uAtmo * uRadius;
  if (d >= 1.0 && distPx < thick) {
    float t = clamp(floor(distPx / uBandPx + dith * 0.6 * (1.0 - uZoom)) * uBandPx / thick, 0.0, 1.0);
    vec2 n = uv / d;
    float sunSide = clamp(dot(n, normalize(uSunView.xy + vec2(1e-4))) * 0.5 + 0.5, 0.0, 1.0);
    sunSide = mix(sunSide, 1.0, step(0.3, uSunView.z) * 0.6);
    float a = (1.0 - t) * mix(0.12, 1.0, sunSide);
    col = mix(col, atmoRamp(t), clamp(a * 1.15, 0.0, 1.0));
  }
  gl_FragColor = vec4(col, 1.0);
}

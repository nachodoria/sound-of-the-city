// Shared helpers, inserted wherever a shader says #include <pp_common>
float pp_hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

// 4x4 ordered (Bayer) dither: the classic pixel-art way to blend two flat colours
float pp_bayer(vec2 fragCoord) {
  vec2 q = mod(floor(fragCoord), 4.0);
  int i = int(q.x + q.y * 4.0);
  float m[16];
  m[0] = 0.;  m[1] = 8.;  m[2] = 2.;  m[3] = 10.;
  m[4] = 12.; m[5] = 4.;  m[6] = 14.; m[7] = 6.;
  m[8] = 3.;  m[9] = 11.; m[10] = 1.; m[11] = 9.;
  m[12] = 15.; m[13] = 7.; m[14] = 13.; m[15] = 5.;
  float r = 0.;
  for (int k = 0; k < 16; k++) { if (k == i) r = m[k]; }
  return (r + 0.5) / 16.0;
}

// 3D value noise on the sphere (no seams, no texture needed) and a small fBm built on it
float pp_hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float pp_noise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(pp_hash3(i), pp_hash3(i + vec3(1, 0, 0)), f.x),
                 mix(pp_hash3(i + vec3(0, 1, 0)), pp_hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(pp_hash3(i + vec3(0, 0, 1)), pp_hash3(i + vec3(1, 0, 1)), f.x),
                 mix(pp_hash3(i + vec3(0, 1, 1)), pp_hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// Roughly 0..1, centred near 0.5
float pp_fbm2(vec3 p) { return (pp_noise(p) * 0.667 + pp_noise(p * 2.03 + 17.1) * 0.333); }
float pp_fbm3(vec3 p) { return (pp_noise(p) * 0.571 + pp_noise(p * 2.03 + 17.1) * 0.286 + pp_noise(p * 4.07 + 3.7) * 0.143); }

// Equirectangular UV for a point on the unit sphere: u = (lon + 180) / 360, v = (90 - lat) / 180 (north at v = 0)
vec2 pp_sphereUv(vec3 p) {
  return vec2(atan(p.x, p.z) * 0.15915494 + 0.5, acos(clamp(p.y, -1.0, 1.0)) * 0.31830989);
}
// Sample with screen-space derivatives that ignore the u = 0 / 1 seam, so mip selection never jumps there
vec4 pp_seamless(sampler2D t, vec2 uv, vec2 dx, vec2 dy) { return textureGrad(t, uv, dx, dy); }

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

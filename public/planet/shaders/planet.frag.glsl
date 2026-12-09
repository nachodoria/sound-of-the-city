precision highp float;
uniform sampler2D uAlbedo;    // day colours (biomes, ocean depth, ice)
uniform sampler2D uNight;     // r: city lights, g: land mask
uniform sampler2D uClouds;    // cloud density
uniform sampler2D uCountries; // r * 255 = country index
uniform vec3 uSun;            // sun direction in the planet frame
uniform vec3 uEye;            // direction to the viewer in the planet frame
uniform float uTime;
uniform float uZoom;          // 0 = whole globe, 1 = zoomed in on a city
uniform float uCloudCover;    // 0..1, how much of the sky is cloudy (default 0.38)
uniform float uCloudOpacity;  // 0..1, opacity of thick cloud (default 0.7)
uniform float uSelected;      // selected country index, 0 for none
varying vec3 vEarth;
varying vec3 vView;
#include <pp_common>

float cloudDensity(vec3 p, float drift, vec2 dx, vec2 dy) {
  vec2 uv = pp_sphereUv(p) + vec2(drift, 0.0);
  float cd = pp_seamless(uClouds, uv, dx, dy).r;
  // Fine billows so cloud edges stay detailed when zoomed in
  cd += (pp_fbm2(p * 210.0 + vec3(drift * 40.0, 0.0, 0.0)) - 0.5) * mix(0.08, 0.2, uZoom);
  return cd;
}

void main() {
  vec3 pe = normalize(vEarth);
  float dith = pp_bayer(gl_FragCoord.xy);

  // Per-pixel UVs from the sphere position, with derivatives that ignore the date-line seam
  vec2 uv = pp_sphereUv(pe);
  vec2 dx = dFdx(uv), dy = dFdy(uv);
  dx.x -= round(dx.x); dy.x -= round(dy.x);

  // Warp the lookup by about one texel so texel edges become organic coastlines and biome borders
  vec2 warp = vec2(pp_fbm2(pe * 140.0), pp_fbm2(pe * 140.0 + 31.7)) - 0.5;
  vec2 wuv = uv + warp * vec2(2.4 / 2048.0, 2.4 / 1024.0);

  vec3 day = pp_seamless(uAlbedo, wuv, dx, dy).rgb;
  vec4 nt = pp_seamless(uNight, wuv, dx, dy);
  float land = step(0.5, nt.g);
  float country = floor(texture2D(uCountries, wuv).r * 255.0 + 0.5);
  float isSel = land * step(0.5, uSelected) * (1.0 - step(0.5, abs(country - uSelected)));

  // Terrain grain: two shade steps of procedural relief, faded in as the camera comes close
  if (uZoom > 0.001) {
    float g = pp_fbm3(pe * 820.0) - 0.5;
    float steps = floor(g * 5.0 + dith) / 5.0;
    day *= 1.0 + steps * mix(0.42, 0.16, 1.0 - land) * uZoom;
  }
  day = mix(day, vec3(1.0, 0.55, 0.30), isSel * 0.28);

  // Clouds drift east; two density steps, both see-through
  float drift = uTime * 0.0016;
  float cd = cloudDensity(pe, drift, dx, dy);
  float edge = 1.0 - uCloudCover;
  float cloudMask = step(edge, cd + (dith - 0.5) * 0.04);
  float thick = step(edge + 0.1, cd);
  float cloud = cloudMask * mix(uCloudOpacity * 0.55, uCloudOpacity, thick);
  vec3 cloudCol = mix(vec3(0.80, 0.86, 0.97), vec3(1.0), thick);

  // Cloud shadows: the same cloud field, nudged away from the sun
  vec3 sunTan = uSun - dot(uSun, pe) * pe;
  vec3 ps = normalize(pe - sunTan * 0.006);
  float shadow = step(edge, cloudDensity(ps, drift, dx, dy)) * (1.0 - cloudMask);
  day *= 1.0 - shadow * 0.22 * (0.35 + 0.65 * uZoom);

  // Posterized sunlight with a dithered terminator
  float L = dot(pe, uSun);
  float lv = floor(clamp(L * 3.0 + 0.15, 0.0, 1.0) * 3.0 + dith) / 3.0;

  // Sun glint on open water: a few hard pixels, rippled by waves
  float glintCore = pow(max(dot(pe, normalize(uSun + uEye)), 0.0), mix(900.0, 260.0, uZoom));
  float waves = pp_noise(pe * 1300.0 + vec3(0.0, uTime * 0.35, 0.0));
  float glint = (1.0 - land) * (1.0 - cloudMask) * step(0.02, L) * step(1.0 - glintCore, waves * 0.9 + dith * 0.1);
  day = mix(day, vec3(1.0, 0.97, 0.86), glint * 0.85);

  vec3 dayc = mix(day, cloudCol, cloud);

  // Limb: a cool darkening on the globe; bright banded haze toward the horizon when zoomed in
  float limb = 1.0 - smoothstep(0.0, 0.66, vView.z);
  dayc = mix(dayc, dayc * vec3(0.55, 0.6, 0.85), limb * 0.5 * (1.0 - uZoom));
  float haze = floor((1.0 - smoothstep(0.0, 0.5, vView.z)) * 5.0 + dith * 0.9) / 5.0 * uZoom;
  dayc = mix(dayc, vec3(0.72, 0.88, 1.0), haze * 0.7);

  vec3 nightc = mix(vec3(0.03, 0.07, 0.17), vec3(0.05, 0.10, 0.10), land);
  nightc = mix(nightc, vec3(0.10, 0.12, 0.22), cloud * 0.6);
  nightc = mix(nightc, vec3(0.35, 0.22, 0.14), isSel * 0.45);
  nightc = mix(nightc, vec3(0.08, 0.14, 0.34), haze * 0.6);
  vec3 c = mix(nightc, dayc, lv);
  if (abs(L) < 0.17 + (dith - 0.5) * 0.04 && lv > 0.0 && lv < 1.0) c = mix(c, c * vec3(1.25, 0.85, 0.75), 0.35);

  // City lights on the night side
  float lights = nt.r * (1.0 - step(0.01, lv)) * (1.0 - cloud * 0.6);
  if (lights > 0.6) c = mix(c, vec3(1.0, 0.86, 0.45), 0.95);
  else if (lights > 0.35) c = mix(c, vec3(1.0, 0.78, 0.36), 0.85);
  else if (lights > 0.05) c = mix(c, vec3(0.95, 0.62, 0.25), 0.55);
  gl_FragColor = vec4(c, 1.0);
}

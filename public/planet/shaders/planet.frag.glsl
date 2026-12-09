precision highp float;
uniform sampler2D uAlbedo;    // day colours (biomes, ocean depth, ice)
uniform sampler2D uNight;     // r: city lights, g: land mask
uniform sampler2D uClouds;    // cloud density
uniform sampler2D uCountries; // r * 255 = country index
uniform vec3 uSun;            // sun direction in the planet frame
uniform float uTime;
uniform float uCloudCover;    // 0..1, how much of the sky is cloudy (default 0.38)
uniform float uCloudOpacity;  // 0..1, opacity of thick cloud (default 0.7)
uniform float uSelected;      // selected country index, 0 for none
varying vec2 vUv;
varying vec3 vEarth;
varying vec3 vView;
#include <pp_common>

void main() {
  vec3 pe = normalize(vEarth);
  float dith = pp_bayer(gl_FragCoord.xy);

  vec3 day = texture2D(uAlbedo, vUv).rgb;
  vec4 nt = texture2D(uNight, vUv);
  float land = step(0.5, nt.g);
  float country = floor(texture2D(uCountries, vUv).r * 255.0 + 0.5);
  float isSel = land * step(0.5, uSelected) * (1.0 - step(0.5, abs(country - uSelected)));
  day = mix(day, vec3(1.0, 0.55, 0.30), isSel * 0.28);

  // Clouds drift east; two density steps, both see-through
  float cd = texture2D(uClouds, vUv + vec2(uTime * 0.0016, 0.0)).r;
  float edge = 1.0 - uCloudCover;
  float cloudMask = step(edge, cd + (dith - 0.5) * 0.04);
  float thick = step(edge + 0.1, cd);
  float cloud = cloudMask * mix(uCloudOpacity * 0.55, uCloudOpacity, thick);
  vec3 cloudCol = mix(vec3(0.80, 0.86, 0.97), vec3(1.0), thick);

  // Posterized sunlight with a dithered terminator
  float L = dot(pe, uSun);
  float lv = floor(clamp(L * 3.0 + 0.15, 0.0, 1.0) * 3.0 + dith) / 3.0;
  vec3 dayc = mix(day, cloudCol, cloud);
  float limb = 1.0 - smoothstep(0.0, 0.66, vView.z);
  dayc = mix(dayc, dayc * vec3(0.55, 0.6, 0.85), limb * 0.5);

  vec3 nightc = mix(vec3(0.03, 0.07, 0.17), vec3(0.05, 0.10, 0.10), land);
  nightc = mix(nightc, vec3(0.10, 0.12, 0.22), cloud * 0.6);
  nightc = mix(nightc, vec3(0.35, 0.22, 0.14), isSel * 0.45);
  vec3 c = mix(nightc, dayc, lv);
  if (abs(L) < 0.17 && lv > 0.0 && lv < 1.0) c = mix(c, c * vec3(1.25, 0.85, 0.75), 0.35);

  // City lights on the night side
  float lights = nt.r * (1.0 - step(0.01, lv)) * (1.0 - cloud * 0.6);
  if (lights > 0.6) c = mix(c, vec3(1.0, 0.86, 0.45), 0.95);
  else if (lights > 0.35) c = mix(c, vec3(1.0, 0.78, 0.36), 0.85);
  else if (lights > 0.05) c = mix(c, vec3(0.95, 0.62, 0.25), 0.55);
  gl_FragColor = vec4(c, 1.0);
}

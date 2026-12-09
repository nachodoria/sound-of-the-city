precision highp float;
varying float vState;
varying float vNight;
varying float vSize;
uniform float uScale;
void main() {
  vec2 p = (gl_PointCoord - 0.5) * vSize / uScale;   // art pixels from the centre
  if (vState < 0.5) {
    gl_FragColor = vec4(mix(vec3(1.0), vec3(0.62, 0.88, 1.0), vNight), 1.0);
    return;
  }
  float r = length(p), outer = vSize / uScale * 0.5;
  vec3 ring = vState > 1.5 ? vec3(1.0, 0.42, 0.3) : vec3(1.0, 0.84, 0.36);
  if (max(abs(p.x), abs(p.y)) < 1.0) { gl_FragColor = vec4(1.0); return; }               // centre
  if (r > outer - 1.6 && r < outer - 0.3) { gl_FragColor = vec4(ring, 1.0); return; }     // 1px ring
  if (r >= outer - 0.3 && r < outer + 0.6) { gl_FragColor = vec4(0.03, 0.05, 0.14, 1.0); return; } // outline
  discard;
}

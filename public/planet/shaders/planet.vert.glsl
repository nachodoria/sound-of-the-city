varying vec2 vUv;
varying vec3 vEarth;   // point on the unit sphere in the planet frame (y = north)
varying vec3 vView;    // surface normal in view space, for limb shading
void main() {
  vUv = uv;
  vEarth = position;
  vView = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}

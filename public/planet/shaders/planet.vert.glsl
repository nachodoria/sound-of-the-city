varying vec3 vEarth;   // point on the unit sphere in the planet frame (y = north)
varying vec3 vView;    // surface normal in view space, for limb shading
void main() {
  vEarth = position;
  vView = normalize(normalMatrix * position); // on a unit sphere the normal is the position
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}

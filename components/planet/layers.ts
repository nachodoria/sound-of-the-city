import * as THREE from "three";
import type { Assets, PlanetMesh } from "./assets";
import type { PixelPlanetOptions } from "./types";
import { latLonToVec, type Vec3 } from "./sun";

/** Uniform objects shared by the layers. They exist before loading so sizing and time work immediately. */
export function createUniforms() {
  const uSun = { value: new THREE.Vector3() }, uEye = { value: new THREE.Vector3(0, 0, 1) };
  const uTime = { value: 0 }, uZoom = { value: 0 }, uScale = { value: 1 }, uSelected = { value: 0 };
  return {
    uSun, uEye, uTime, uZoom, uSelected,
    /** Art pixels per marker pixel */
    uScale,
    sky: {
      uCenter: { value: new THREE.Vector2() }, uRadius: { value: 1 }, uSunView: { value: new THREE.Vector3() }, uTime,
      uAtmo: { value: 0.16 }, uBandPx: { value: 9 }, uZoom,
    },
    marker: { uSun, uTime, uScale, uZoom },
    // The pin is chunkier than the city dots so it reads at a glance in the zoomed view
    pin: { uTime, uScale: { value: 2 }, uRes: { value: new THREE.Vector2(1, 1) }, uShow: { value: 0 } },
  };
}
export type Uniforms = ReturnType<typeof createUniforms>;

/** Lifts markers just off the ground so they never sink into it. */
export const surfacePoint = (lat: number, lon: number): Vec3 => {
  const v = latLonToVec(lat, lon);
  return [v[0] * 1.004, v[1] * 1.004, v[2] * 1.004];
};

/**
 * The planet, drawn from a few meshes of rising detail that share one material. Each frame shows the lightest
 * mesh whose outline is still round at the current size, so the globe stays cheap and the horizon stays smooth.
 * Swapping is invisible: the shaders compute everything per pixel from the sphere, not from the mesh.
 */
export function createPlanet(a: Assets, u: Uniforms, opts: PixelPlanetOptions) {
  const material = new THREE.ShaderMaterial({
    vertexShader: a.shaders["planet.vert"], fragmentShader: a.shaders["planet.frag"],
    uniforms: {
      uAlbedo: { value: a.albedo }, uNight: { value: a.night }, uClouds: { value: a.clouds }, uCountries: { value: a.countries },
      uSun: u.uSun, uEye: u.uEye, uTime: u.uTime, uZoom: u.uZoom, uSelected: u.uSelected,
      uCloudCover: { value: opts.cloudCover ?? 0.38 }, uCloudOpacity: { value: opts.cloudOpacity ?? 0.7 },
    },
  });
  const object = new THREE.Group();
  object.name = "planet";
  const levels: { mesh: THREE.Mesh; maxRadiusPx: number }[] = [];
  const addLevel = (m: PlanetMesh) => {
    const mesh = new THREE.Mesh(m.geometry, material);
    object.add(mesh);
    levels.push({ mesh, maxRadiusPx: m.maxRadiusPx });
    levels.sort((x, y) => x.maxRadiusPx - y.maxRadiusPx);
  };
  addLevel(a.globe);
  return {
    object,
    addLevel,
    /** Pick the mesh for a planet radius in art pixels. */
    update(radiusPx: number) {
      const show = levels.find((l) => l.maxRadiusPx >= radiusPx) ?? levels[levels.length - 1];
      for (const l of levels) l.mesh.visible = l === show;
    },
    /** Number of vertices drawn right now (for checks and debugging). */
    get vertexCount() { return levels.find((l) => l.mesh.visible)?.mesh.geometry.getAttribute("position").count ?? 0; },
  };
}

/** Atmosphere, stars and space: one full-screen quad behind the planet. */
export function createSky(a: Assets, u: Uniforms) {
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ vertexShader: a.shaders["sky.vert"], fragmentShader: a.shaders["sky.frag"], uniforms: u.sky, depthWrite: false }));
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  return sky;
}

/** One point per city; `state` is 0 idle, 1 hovered, 2 selected. */
export function createMarkers(a: Assets, u: Uniforms, positions: Float32Array, state: Float32Array) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("state", new THREE.BufferAttribute(state, 1));
  const markers = new THREE.Points(geometry, new THREE.ShaderMaterial({
    vertexShader: a.shaders["marker.vert"], fragmentShader: a.shaders["marker.frag"], uniforms: u.marker,
    depthTest: false, // the vertex shader already hides far-side cities; this keeps rings whole near the rim
  }));
  markers.renderOrder = 1;
  markers.frustumCulled = false;
  return markers;
}

/** The bobbing map pin over the selected city. Its visibility is the uShow pin uniform. */
export function createPin(a: Assets, u: Uniforms) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(3), 3));
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    vertexShader: a.shaders["pin.vert"], fragmentShader: a.shaders["pin.frag"], uniforms: u.pin,
    depthTest: false, depthWrite: false,
  }));
  points.renderOrder = 2;
  points.frustumCulled = false;
  return {
    object: points,
    place(lat: number, lon: number) {
      (geometry.attributes.position as THREE.BufferAttribute).set(surfacePoint(lat, lon)).needsUpdate = true;
    },
  };
}

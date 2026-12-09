import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { City, Country } from "./types";

// The models are baked from assets/planet/ by scripts/bake-planet.mjs (npm run bake:planet):
//   models/planet.glb     globe mesh + the four surface textures, everything the first frame needs
//   models/planet-hd.glb  dense mesh for the zoomed-in horizon, fetched once the globe is up

/** A planet mesh, and the largest on-screen radius (art pixels) at which its outline still looks round. */
export type PlanetMesh = { geometry: THREE.BufferGeometry; maxRadiusPx: number };

export type Assets = {
  globe: PlanetMesh;
  albedo: THREE.Texture; night: THREE.Texture; clouds: THREE.Texture; countries: THREE.DataTexture;
  countryIds: Uint8Array; idW: number; idH: number;
  shaders: Record<string, string>;
  cities: City[]; countryList: Country[];
};

const SHADERS = ["common", "planet.vert", "planet.frag", "sky.vert", "sky.frag", "marker.vert", "marker.frag", "pin.vert", "pin.frag"];

async function fetchOk(url: string): Promise<Response> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Could not load ${url} (${r.status})`);
  return r;
}

const gltfLoader = () => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

/** A chord of length L on the unit sphere sags L²/8 below it; keep that under half a pixel. */
function accurateRadiusPx(g: THREE.BufferGeometry): number {
  const p = g.getAttribute("position"), index = g.getIndex();
  const n = index ? index.count : p.count, vi = (k: number) => (index ? index.getX(k) : k);
  let maxL2 = 0;
  for (let t = 0; t + 2 < n; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = vi(t + e), b = vi(t + ((e + 1) % 3));
      const l2 = (p.getX(a) - p.getX(b)) ** 2 + (p.getY(a) - p.getY(b)) ** 2 + (p.getZ(a) - p.getZ(b)) ** 2;
      if (l2 > maxL2) maxL2 = l2;
    }
  }
  return maxL2 > 0 ? 4 / maxL2 : Infinity;
}

function planetMesh(gltf: GLTF, file: string): PlanetMesh {
  const mesh = gltf.scene.getObjectByProperty("isMesh", true) as THREE.Mesh | undefined;
  if (!mesh) throw new Error(`${file} has no mesh`);
  // Quantized positions may come with a node transform that maps them back onto the unit sphere
  mesh.updateWorldMatrix(true, false);
  if (!mesh.matrixWorld.equals(new THREE.Matrix4())) mesh.geometry.applyMatrix4(mesh.matrixWorld);
  return { geometry: mesh.geometry, maxRadiusPx: accurateRadiusPx(mesh.geometry) };
}

/** Everything the globe needs for its first frame. */
export async function loadAssets(base: string): Promise<Assets> {
  const [gltf, cities, countryList, ...shaderSrc] = await Promise.all([
    gltfLoader().loadAsync(`${base}models/planet.glb`),
    fetchOk(`${base}data/cities.json`).then((r) => r.json() as Promise<City[]>),
    fetchOk(`${base}data/countries.json`).then((r) => r.json() as Promise<Country[]>),
    ...SHADERS.map((n) => fetchOk(`${base}shaders/${n}.glsl`).then((r) => r.text())),
  ]);

  // The textures are shader inputs rather than material slots, so ask the loader for them by name. Their
  // filtering and wrapping are baked into the model; images decode as ImageBitmaps with exact pixel values.
  const textures = new Map<string, THREE.Texture>();
  for (const t of (await gltf.parser.getDependencies("texture")) as THREE.Texture[]) textures.set(t.name, t);
  const tex = (name: string) => {
    const t = textures.get(name);
    if (!t) throw new Error(`planet.glb has no ${name} texture`);
    t.colorSpace = THREE.NoColorSpace; // data, not colours to convert
    return t;
  };

  // Read the country index map on the CPU for picking, and give the GPU a one-channel copy of it.
  const idTex = tex("countries");
  const img = idTex.image as ImageBitmap | HTMLImageElement;
  const cv = document.createElement("canvas");
  cv.width = img.width; cv.height = img.height;
  const ctx = cv.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0);
  const rgba = ctx.getImageData(0, 0, cv.width, cv.height).data;
  const countryIds = new Uint8Array(cv.width * cv.height);
  for (let i = 0; i < countryIds.length; i++) countryIds[i] = rgba[i * 4];
  idTex.dispose();
  if ("close" in img) img.close();
  const countries = new THREE.DataTexture(countryIds, cv.width, cv.height, THREE.RedFormat, THREE.UnsignedByteType);
  countries.magFilter = countries.minFilter = THREE.NearestFilter;
  countries.wrapS = THREE.RepeatWrapping;
  countries.generateMipmaps = false; countries.flipY = false; countries.needsUpdate = true;

  const shaders: Record<string, string> = {};
  SHADERS.forEach((n, i) => { shaders[n] = shaderSrc[i]; });
  return {
    globe: planetMesh(gltf, "planet.glb"),
    albedo: tex("albedo"), night: tex("night"), clouds: tex("clouds"), countries,
    countryIds, idW: cv.width, idH: cv.height, shaders, cities, countryList,
  };
}

/** The dense mesh for the zoomed-in view. */
export async function loadDetailMesh(base: string): Promise<PlanetMesh> {
  return planetMesh(await gltfLoader().loadAsync(`${base}models/planet-hd.glb`), "planet-hd.glb");
}

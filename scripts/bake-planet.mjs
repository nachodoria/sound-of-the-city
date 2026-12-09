// Bakes the planet's runtime models from the sources in assets/planet/. Run it after changing a source:
//
//   npm run bake:planet
//
// public/planet/models/planet.glb     globe mesh (the source model) + the four surface textures, one request
// public/planet/models/planet-hd.glb  dense mesh for the zoomed-in horizon view, fetched once the globe is up
//
// Geometry is position-only (the shaders derive normals and texture coordinates from the unit sphere),
// reordered for the GPU vertex cache, quantized to 16 bits and meshopt-compressed.
//
// Textures are embedded as the original lossless PNGs, with their sampling baked into glTF samplers. GPU
// formats like KTX2/Basis are lossy: they would blur the pixel-art palette and corrupt the country index map,
// which must keep exact values.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { Document, NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { reorder, quantize } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";

const SRC = "assets/planet";
const OUT = "public/planet/models";

const GL = { NEAREST: 9728, LINEAR: 9729, NEAREST_MIPMAP_NEAREST: 9984, LINEAR_MIPMAP_LINEAR: 9987, REPEAT: 10497, CLAMP: 33071 };
const TEXTURES = [
  // Palette art: every art pixel takes one real texel colour at every mip level, so the planet stays crisp
  { name: "albedo", file: "earth_albedo.png", mag: GL.NEAREST, min: GL.NEAREST_MIPMAP_NEAREST },
  { name: "night", file: "earth_night.png", mag: GL.NEAREST, min: GL.NEAREST_MIPMAP_NEAREST },
  // A density field the shader thresholds: smooth filtering gives clean cloud outlines
  { name: "clouds", file: "earth_clouds.png", mag: GL.LINEAR, min: GL.LINEAR_MIPMAP_LINEAR },
  // Country index per texel, read exactly (no blending, no mipmaps)
  { name: "countries", file: "earth_countries.png", mag: GL.NEAREST, min: GL.NEAREST },
];

/** Sphere tessellation for the zoomed view: an equi-angular cube sphere, which spreads its vertices evenly. */
const HD_SEGMENTS = 64;

const io = new NodeIO()
  .registerExtensions([EXTMeshoptCompression, KHRMeshQuantization])
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder });

function planetDoc(name, positions, indices) {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const prim = doc.createPrimitive()
    .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(positions).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType("SCALAR").setArray(indices).setBuffer(buffer));
  const node = doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim));
  doc.createScene("Planet").addChild(node);
  return doc;
}

async function compress(doc) {
  await doc.transform(
    reorder({ encoder: MeshoptEncoder, target: "size" }),
    quantize({ quantizePosition: 16 }), // 1/65535 of the radius: under a tenth of a pixel at the closest zoom
  );
  doc.createExtension(EXTMeshoptCompression).setRequired(true)
    .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
}

/** Largest planet radius, in pixels, at which the mesh's flat edges stay within half a pixel of a true circle. */
function accurateRadiusPx(positions, indices) {
  let maxL2 = 0;
  for (let t = 0; t < indices.length; t += 3) {
    for (let e = 0; e < 3; e++) {
      const a = indices[t + e] * 3, b = indices[t + ((e + 1) % 3)] * 3;
      const l2 = (positions[a] - positions[b]) ** 2 + (positions[a + 1] - positions[b + 1]) ** 2 + (positions[a + 2] - positions[b + 2]) ** 2;
      if (l2 > maxL2) maxL2 = l2;
    }
  }
  return 4 / maxL2; // a chord of length L sags L²/8 below the circle; R·L²/8 ≤ ½ px
}

function cubeSphere(n) {
  // [normal, u, v] per face, with u × v = normal so triangles wind counter-clockwise seen from outside
  const FACES = [
    [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
  ];
  const pos = [], idx = [], shared = new Map();
  for (const [N, U, V] of FACES) {
    const ids = [];
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const a = Math.tan(((i / n) * 2 - 1) * (Math.PI / 4)), b = Math.tan(((j / n) * 2 - 1) * (Math.PI / 4));
        const p = [0, 1, 2].map((k) => N[k] + U[k] * a + V[k] * b);
        const l = Math.hypot(...p);
        const q = p.map((x) => x / l);
        const key = q.map((x) => Math.round(x * 1e6)).join(","); // face edges share their vertices
        let id = shared.get(key);
        if (id === undefined) { id = pos.length / 3; pos.push(...q); shared.set(key, id); }
        ids.push(id);
      }
    }
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const a = ids[j * (n + 1) + i], b = ids[j * (n + 1) + i + 1];
        const c = ids[(j + 1) * (n + 1) + i], d = ids[(j + 1) * (n + 1) + i + 1];
        idx.push(a, b, d, a, d, c);
      }
    }
  }
  const positions = new Float32Array(pos);
  return { positions, indices: positions.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx) };
}

/** Add glTF textures + samplers for the embedded images. They are shader inputs, not material slots. */
function withTextures(glb) {
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  const jsonLen = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLen)));
  const bin = glb.subarray(20 + jsonLen + 8);
  json.samplers = [];
  json.textures = [];
  for (const t of TEXTURES) {
    const source = json.images.findIndex((img) => img.name === t.name);
    if (source < 0) throw new Error(`image ${t.name} missing from the baked model`);
    json.samplers.push({ magFilter: t.mag, minFilter: t.min, wrapS: GL.REPEAT, wrapT: GL.CLAMP });
    json.textures.push({ name: t.name, source, sampler: json.samplers.length - 1 });
  }
  const pad = (bytes, fill) => {
    const out = new Uint8Array(Math.ceil(bytes.length / 4) * 4).fill(fill);
    out.set(bytes);
    return out;
  };
  const jsonChunk = pad(new TextEncoder().encode(JSON.stringify(json)), 0x20);
  const binChunk = pad(bin, 0);
  const out = new Uint8Array(12 + 8 + jsonChunk.length + 8 + binChunk.length);
  const w = new DataView(out.buffer);
  w.setUint32(0, 0x46546c67, true); w.setUint32(4, 2, true); w.setUint32(8, out.length, true);
  w.setUint32(12, jsonChunk.length, true); w.setUint32(16, 0x4e4f534a, true); out.set(jsonChunk, 20);
  const b = 20 + jsonChunk.length;
  w.setUint32(b, binChunk.length, true); w.setUint32(b + 4, 0x004e4942, true); out.set(binChunk, b + 8);
  return out;
}

async function main() {
  await MeshoptEncoder.ready;
  await mkdir(OUT, { recursive: true });

  // Globe: the source model's geometry, without the normals and UVs the shaders never read
  const src = await io.read(`${SRC}/planet.source.glb`);
  const prim = src.getRoot().listMeshes()[0].listPrimitives()[0];
  const lo = { positions: Float32Array.from(prim.getAttribute("POSITION").getArray()), indices: prim.getIndices().getArray().slice() };
  const globe = planetDoc("Planet", lo.positions, lo.indices);
  for (const t of TEXTURES) {
    globe.createTexture(t.name).setMimeType("image/png").setImage(await readFile(`${SRC}/textures/${t.file}`));
  }
  await compress(globe);
  const globeGlb = withTextures(await io.writeBinary(globe));
  await writeFile(`${OUT}/planet.glb`, globeGlb);

  const hi = cubeSphere(HD_SEGMENTS);
  const hd = planetDoc("PlanetHD", hi.positions, hi.indices);
  await compress(hd);
  const hdGlb = await io.writeBinary(hd);
  await writeFile(`${OUT}/planet-hd.glb`, hdGlb);

  const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
  console.log(`planet.glb     ${kb(globeGlb.length)}  ${lo.positions.length / 3} vertices, sharp up to a ${Math.round(accurateRadiusPx(lo.positions, lo.indices))} px radius, 4 textures`);
  console.log(`planet-hd.glb  ${kb(hdGlb.length)}  ${hi.positions.length / 3} vertices, sharp up to a ${Math.round(accurateRadiusPx(hi.positions, hi.indices))} px radius`);
}

main().catch((e) => { console.error(e); process.exit(1); });

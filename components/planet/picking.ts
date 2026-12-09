import * as THREE from "three";
import type { Assets } from "./assets";
import type { Country } from "./types";
import { vecToLatLon } from "./sun";

const tmp = new THREE.Vector3(), ndc = new THREE.Vector3();

/** Cities this close to the rim (view-space z of the unit sphere) can't be picked or tagged. */
export const RIM = 0.12;

/**
 * Index of the city marker nearest a pointer, or -1. `x`/`y` are CSS pixels inside `rect`; `reach` is the pick
 * radius in CSS pixels. The `sticky` city is kept while the pointer stays near it, so the tag doesn't flicker
 * between neighbours.
 */
export function nearestCity(
  positions: Float32Array, pivot: THREE.Object3D, camera: THREE.Camera,
  rect: { width: number; height: number }, x: number, y: number, reach: number, sticky: number,
): number {
  let best = -1, bestD = reach * reach, stickyD = Infinity;
  for (let i = 0; i < positions.length / 3; i++) {
    tmp.fromArray(positions, i * 3).applyMatrix4(pivot.matrixWorld);
    if (tmp.z < RIM) continue; // far side or right at the rim
    tmp.project(camera);
    const d = ((tmp.x + 1) / 2 * rect.width - x) ** 2 + ((1 - tmp.y) / 2 * rect.height - y) ** 2;
    if (i === sticky) stickyD = d;
    if (d < bestD) { bestD = d; best = i; }
  }
  if (sticky >= 0 && stickyD < (reach * 1.4) ** 2 && stickyD < bestD * 2.2) return sticky;
  return best;
}

/**
 * The latitude/longitude under a pointer, or null off the planet. The camera is orthographic and looks down -z
 * at a unit sphere on the origin, so the ray is intersected analytically.
 */
export function surfaceAt(
  camera: THREE.Camera, pivot: THREE.Object3D, rect: { width: number; height: number }, x: number, y: number,
): { lat: number; lon: number } | null {
  ndc.set((x / rect.width) * 2 - 1, -(y / rect.height) * 2 + 1, 0).unproject(camera);
  const d2 = ndc.x * ndc.x + ndc.y * ndc.y;
  if (d2 >= 1) return null;
  const p = pivot.worldToLocal(tmp.set(ndc.x, ndc.y, Math.sqrt(1 - d2))).normalize();
  return vecToLatLon([p.x, p.y, p.z]);
}

/** The country at a place, from the index map; null over the ocean. */
export function countryAt(a: Assets, lat: number, lon: number): Country | null {
  const i = Math.min(a.idW - 1, Math.floor(((lon + 180) / 360) * a.idW));
  const j = Math.min(a.idH - 1, Math.floor(((90 - lat) / 180) * a.idH));
  const idx = a.countryIds[j * a.idW + i];
  return idx ? a.countryList[idx - 1] ?? null : null;
}

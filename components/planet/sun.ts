/**
 * Sun position helpers. Accurate to roughly a quarter of a degree, which is far finer
 * than one pixel on the planet, and needs no network or library.
 */
const DEG = Math.PI / 180;

export type Vec3 = [number, number, number];

/** Sub-solar point (where the sun is straight overhead) for a moment in time. */
export function subsolarPoint(date: Date): { lat: number; lon: number } {
  const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 0);
  const dayOfYear = (date.getTime() - startOfYear) / 864e5;
  // Equation of time (minutes): how far the real sun runs ahead of or behind clock noon.
  const b = (2 * Math.PI * (dayOfYear - 81)) / 364;
  const eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const declination = -23.44 * Math.cos((2 * Math.PI * (dayOfYear + 10)) / 365);
  const utcHours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  let lon = -15 * (utcHours - 12 + eot / 60);
  lon = ((lon + 540) % 360) - 180;
  return { lat: declination, lon };
}

/** Unit vector in the planet's frame: x = east at lon 90, y = north pole, z = lon 0 on the equator. */
export function latLonToVec(lat: number, lon: number): Vec3 {
  const la = lat * DEG, lo = lon * DEG;
  return [Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)];
}

export function vecToLatLon(v: Vec3): { lat: number; lon: number } {
  return { lat: Math.asin(Math.max(-1, Math.min(1, v[1]))) / DEG, lon: Math.atan2(v[0], v[2]) / DEG };
}

export function sunVector(date: Date): Vec3 {
  const s = subsolarPoint(date);
  return latLonToVec(s.lat, s.lon);
}

/** Local apparent solar time at a longitude, as "HH:MM". */
export function solarTime(date: Date, lon: number): string {
  const h = ((date.getUTCHours() + date.getUTCMinutes() / 60 + lon / 15) % 24 + 24) % 24;
  return `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.floor((h % 1) * 60)).padStart(2, "0")}`;
}

/** Sun altitude above the horizon in degrees (negative means night). */
export function sunAltitude(date: Date, lat: number, lon: number): number {
  const p = latLonToVec(lat, lon), s = sunVector(date);
  return Math.asin(p[0] * s[0] + p[1] * s[1] + p[2] * s[2]) / DEG;
}

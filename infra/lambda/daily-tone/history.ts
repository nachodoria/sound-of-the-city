/**
 * The last 48 hours of weather for every city, from Open-Meteo's past hours (free, no key). Fifty places go in
 * one request and each place counts as one call, so a daily run adds 164 calls to the hourly job's ~7,900.
 */
import { getJson } from "../world-data/openMeteo";
import type { City } from "../world-data/world";

export type HistoryPoint = { time: string; code: number; temperatureC: number; precipitationMm: number; windKmh: number };

const URL_BASE = "https://api.open-meteo.com/v1/forecast";
const BATCH = 50;

type Hourly = { time: string[]; temperature_2m: number[]; precipitation: number[]; weather_code: number[]; wind_speed_10m: number[] };

/** Hours up to now, oldest first. Cities whose batch failed are left out (they just can't be picked today). */
export async function fetchHistory(cities: City[], now = Date.now()): Promise<{ history: Map<string, HistoryPoint[]>; errors: string[] }> {
  const history = new Map<string, HistoryPoint[]>();
  const errors: string[] = [];
  for (let i = 0; i < cities.length; i += BATCH) {
    const batch = cities.slice(i, i + BATCH);
    const q = new URLSearchParams({
      latitude: batch.map((c) => c.lat.toFixed(2)).join(","),
      longitude: batch.map((c) => c.lon.toFixed(2)).join(","),
      hourly: "temperature_2m,precipitation,weather_code,wind_speed_10m",
      past_days: "2",
      forecast_days: "1",
      timezone: "GMT",
    });
    try {
      const json = await getJson(`${URL_BASE}?${q}`);
      const list = (Array.isArray(json) ? json : [json]) as { hourly?: Hourly }[];
      batch.forEach((city, j) => {
        const h = list[j]?.hourly;
        if (!h?.time) return;
        const points = h.time
          .map((t, k) => ({ time: `${t}:00Z`, code: h.weather_code[k], temperatureC: h.temperature_2m[k], precipitationMm: h.precipitation[k], windKmh: h.wind_speed_10m[k] }))
          .filter((p) => Date.parse(p.time) <= now && Date.parse(p.time) > now - 48 * 3_600_000 && [p.code, p.temperatureC, p.precipitationMm, p.windKmh].every((v) => typeof v === "number"));
        if (points.length >= 36) history.set(city.id, points);
      });
    } catch (e) {
      errors.push(`history ${i}–${i + batch.length - 1}: ${String(e).slice(0, 120)}`);
    }
  }
  return { history, errors };
}

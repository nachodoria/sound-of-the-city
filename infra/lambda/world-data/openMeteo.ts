import type { Air, City, Weather } from "./world";

// Open-Meteo: free, no key, non-commercial use, under 10,000 calls a day, 5,000 an hour and 600 a minute.
// Several places go in one request, but each place counts as a call. An hourly run of 164 places is
// 328 calls (weather + air), about 7,900 a day.

const WEATHER_URL = "https://api.open-meteo.com/v1/forecast";
const AIR_URL = "https://air-quality-api.open-meteo.com/v1/air-quality";
const WEATHER_FIELDS = [
  "temperature_2m", "apparent_temperature", "relative_humidity_2m", "is_day", "precipitation", "snowfall",
  "weather_code", "cloud_cover", "wind_speed_10m", "wind_gusts_10m",
];
const AIR_FIELDS = ["us_aqi", "european_aqi", "pm2_5", "pm10", "nitrogen_dioxide", "ozone"];

/** Places per request: keeps the URL short and a failure local to one batch. */
const BATCH = 50;

type Current = Record<string, number | string | null | undefined>;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** GET JSON with a timeout, retrying rate limits, server errors and network failures. */
export async function getJson(url: string, attempts = 3): Promise<unknown> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    if (i > 0) await sleep(1000 * 3 ** (i - 1)); // 1 s, then 3 s
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(15_000), headers: { accept: "application/json" } });
      if (res.ok) return await res.json();
      const body = (await res.text()).slice(0, 200);
      last = new Error(`HTTP ${res.status} from ${new URL(url).host}: ${body}`);
      if (res.status !== 429 && res.status < 500) break; // a bad request won't get better
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

/** Fetch `current` values for a batch of places. One place returns an object, several an array, in order. */
async function fetchCurrent(base: string, fields: string[], places: City[]): Promise<Current[]> {
  const q = new URLSearchParams({
    latitude: places.map((p) => p.lat.toFixed(2)).join(","),
    longitude: places.map((p) => p.lon.toFixed(2)).join(","),
    current: fields.join(","),
    timezone: "GMT",
  });
  const json = await getJson(`${base}?${q}`);
  const list = (Array.isArray(json) ? json : [json]) as { current?: Current }[];
  if (list.length !== places.length || list.some((r) => !r?.current)) {
    throw new Error(`${new URL(base).host} returned ${list.length} results for ${places.length} places`);
  }
  return list.map((r) => r.current!);
}

/** Open-Meteo times are "2026-12-09T20:30" in GMT. */
const isoTime = (t: unknown) => (typeof t === "string" ? new Date(`${t}:00Z`).toISOString() : new Date().toISOString());
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const num0 = (v: unknown) => num(v) ?? 0;

/** WMO weather interpretation codes, in plain words. */
export function describeWeather(code: number): string {
  const words: Record<number, string> = {
    0: "clear sky", 1: "mainly clear", 2: "partly cloudy", 3: "overcast", 45: "fog", 48: "freezing fog",
    51: "light drizzle", 53: "drizzle", 55: "heavy drizzle", 56: "light freezing drizzle", 57: "freezing drizzle",
    61: "light rain", 63: "rain", 65: "heavy rain", 66: "light freezing rain", 67: "freezing rain",
    71: "light snow", 73: "snow", 75: "heavy snow", 77: "snow grains",
    80: "light showers", 81: "showers", 82: "violent showers", 85: "light snow showers", 86: "snow showers",
    95: "thunderstorm", 96: "thunderstorm with hail", 99: "thunderstorm with heavy hail",
  };
  return words[code] ?? "unknown";
}

function toWeather(c: Current): Weather {
  const code = num0(c.weather_code);
  return {
    time: isoTime(c.time),
    condition: describeWeather(code),
    code,
    isDay: c.is_day === 1,
    temperatureC: num0(c.temperature_2m),
    feelsLikeC: num0(c.apparent_temperature),
    humidity: num0(c.relative_humidity_2m),
    cloudCover: num0(c.cloud_cover),
    precipitationMm: num0(c.precipitation),
    snowfallCm: num0(c.snowfall),
    windKmh: num0(c.wind_speed_10m),
    gustKmh: num0(c.wind_gusts_10m),
  };
}

function toAir(c: Current): Air {
  return {
    time: isoTime(c.time),
    usAqi: num(c.us_aqi), europeanAqi: num(c.european_aqi),
    pm25: num(c.pm2_5), pm10: num(c.pm10), no2: num(c.nitrogen_dioxide), ozone: num(c.ozone),
  };
}

export type Fetched<T> = { values: Map<string, T>; errors: string[] };

async function fetchAll<T>(places: City[], base: string, fields: string[], map: (c: Current) => T): Promise<Fetched<T>> {
  const values = new Map<string, T>(), errors: string[] = [];
  for (let i = 0; i < places.length; i += BATCH) {
    const batch = places.slice(i, i + BATCH);
    try {
      const rows = await fetchCurrent(base, fields, batch);
      batch.forEach((p, j) => values.set(p.id, map(rows[j])));
    } catch (e) {
      errors.push(`${batch[0].id}…${batch[batch.length - 1].id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return { values, errors };
}

export const fetchWeather = (places: City[]) => fetchAll(places, WEATHER_URL, WEATHER_FIELDS, toWeather);
export const fetchAir = (places: City[]) => fetchAll(places, AIR_URL, AIR_FIELDS, toAir);

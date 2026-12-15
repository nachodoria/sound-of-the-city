/**
 * Which cities changed the most in the last 24 hours. Plain code, no AI: each city gets a score from its weather
 * history, and the facts behind the score are written here so the agent only has to put them into words.
 */
import type { Place } from "../world-data/world";
import type { HistoryPoint } from "./history";

export type Ranked = { cityId: string; score: number; facts: string[] };

const isSnow = (p: HistoryPoint) => (p.code >= 71 && p.code <= 77) || p.code === 85 || p.code === 86;
/** Rain, not snow: snow has its own fact */
const isWet = (p: HistoryPoint) => !isSnow(p) && ((p.code >= 51 && p.code <= 67) || (p.code >= 80 && p.code <= 82) || p.code >= 95 || p.precipitationMm > 0.1);
const isStorm = (p: HistoryPoint) => p.code >= 95;

/** Coarse sky groups: light → moderate rain is not a change, clear → rain is. */
function group(code: number): string {
  if (code <= 1) return "clear";
  if (code <= 3) return "cloudy";
  if (code === 45 || code === 48) return "fog";
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return "snow";
  if (code >= 95) return "storm";
  return "rain";
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const max = (xs: number[]) => Math.max(...xs);
const r1 = (n: number) => Math.round(n * 10) / 10;

export function scoreCity(cityId: string, h: HistoryPoint[], place: Place | undefined): Ranked {
  const now = h[h.length - 1];
  const dayAgo = h[Math.max(0, h.length - 25)];
  const last = h.slice(-24);
  const before = h.slice(0, -24);
  let score = 0;
  const facts: { weight: number; text: string }[] = [];
  const add = (weight: number, text: string) => { score += weight; facts.push({ weight, text }); };

  if (group(now.code) !== group(dayAgo.code)) add(3, `${group(dayAgo.code)} a day ago, ${group(now.code)} now`);

  const wetHours = last.filter(isWet).length;
  const wetBefore = before.filter(isWet).length;
  if (wetHours >= 3 && wetBefore === 0) add(3, `first rain after ${before.length}+ dry hours`);
  else if (wetHours === 0 && wetBefore >= 6) add(2, `dry again after ${wetBefore} wet hours`);
  const rain = sum(last.filter(isWet).map((p) => p.precipitationMm));
  if (rain >= 10) add(Math.min(3, rain / 10), `${Math.round(rain)} mm of rain in 24 hours`);

  if (last.some(isStorm) && !before.some(isStorm)) add(2, "thunderstorms in the last day");
  if (last.some(isSnow) && !before.some(isSnow)) add(2, "first snow in two days");

  const dt = now.temperatureC - dayAgo.temperatureC;
  if (Math.abs(dt) >= 3) add(Math.min(5, Math.abs(dt) / 2), `${r1(Math.abs(dt))} °C ${dt < 0 ? "colder" : "warmer"} than this time yesterday`);

  const gust = max(last.map((p) => p.windKmh)) - max(before.map((p) => p.windKmh));
  if (gust >= 15) add(2, `winds up to ${Math.round(max(last.map((p) => p.windKmh)))} km/h, up from ${Math.round(max(before.map((p) => p.windKmh)))}`);

  const aqi = place?.air?.usAqi;
  if (typeof aqi === "number" && aqi > 150) add(1, `air quality unhealthy (US AQI ${Math.round(aqi)})`);

  return { cityId, score: r1(score), facts: facts.sort((a, b) => b.weight - a.weight).map((f) => f.text).slice(0, 4) };
}

/**
 * The top `count` cities, skipping yesterday's picks and keeping them in different countries so the Tone travels.
 * Cities with nothing notable (score 0) are never picked.
 */
export function pickCities(
  history: Map<string, HistoryPoint[]>,
  places: Record<string, Place>,
  countryOf: (id: string) => string,
  exclude: Set<string>,
  count = 2,
): Ranked[] {
  const ranked = [...history]
    .filter(([id]) => !exclude.has(id))
    .map(([id, h]) => scoreCity(id, h, places[id]))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.cityId.localeCompare(b.cityId));
  const picked: Ranked[] = [];
  for (const r of ranked) {
    if (picked.length >= count) break;
    if (picked.some((p) => countryOf(p.cityId) === countryOf(r.cityId))) continue;
    picked.push(r);
  }
  return picked;
}

import citiesJson from "../../../public/planet/data/cities.json";
import { fetchAir, fetchWeather } from "./openMeteo";
import { fetchTraffic, type FetchedTraffic } from "./tomtom";
import type { City, WorldFile } from "./world";

/** The same places the planet shows: public/planet/data/cities.json is the one list. */
export const CITIES: City[] = (citiesJson as City[]).map(({ id, name, lat, lon }) => ({ id, name, lat, lon }));

export type CollectResult = {
  world: WorldFile;
  /** Places with a fresh value from this run */
  freshWeather: number;
  freshAir: number;
  /** null when no TomTom key is set (traffic skipped) */
  freshTraffic: number | null;
  noTrafficCoverage: string[];
  errors: string[];
};

/**
 * Fetch the current conditions of every place. Traffic needs a TomTom key; without one it is skipped. When a batch fails, its places keep their values from the
 * previous file (their `time` shows how old they are), so one bad request never blanks part of the planet.
 */
export async function collect(previous: WorldFile | null, tomtomKey: string | null, cities: City[] = CITIES): Promise<CollectResult> {
  const noTraffic: FetchedTraffic = { values: new Map(), noCoverage: [], errors: [] };
  const [weather, air, traffic] = await Promise.all([
    fetchWeather(cities), fetchAir(cities), tomtomKey ? fetchTraffic(cities, tomtomKey) : noTraffic,
  ]);
  const uncovered = new Set(traffic.noCoverage);
  const places: WorldFile["places"] = {};
  for (const c of cities) {
    const before = previous?.places?.[c.id];
    places[c.id] = {
      weather: weather.values.get(c.id) ?? before?.weather ?? null,
      air: air.values.get(c.id) ?? before?.air ?? null,
      // No coverage is an answer (null); a failed fetch keeps the last value, whose time shows its age
      traffic: uncovered.has(c.id) ? null : traffic.values.get(c.id) ?? before?.traffic ?? null,
    };
  }
  return {
    world: { version: 1, generatedAt: new Date().toISOString(), places },
    freshWeather: weather.values.size,
    freshAir: air.values.size,
    freshTraffic: tomtomKey ? traffic.values.size : null,
    noTrafficCoverage: traffic.noCoverage,
    errors: [
      ...weather.errors.map((e) => `weather ${e}`), ...air.errors.map((e) => `air ${e}`),
      ...traffic.errors.map((e) => `traffic ${e}`),
    ],
  };
}

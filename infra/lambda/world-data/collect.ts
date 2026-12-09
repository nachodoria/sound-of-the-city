import citiesJson from "../../../public/planet/data/cities.json";
import { fetchAir, fetchWeather } from "./openMeteo";
import type { City, WorldFile } from "./world";

/** The same places the planet shows: public/planet/data/cities.json is the one list. */
export const CITIES: City[] = (citiesJson as City[]).map(({ id, name, lat, lon }) => ({ id, name, lat, lon }));

export type CollectResult = {
  world: WorldFile;
  /** Places with a fresh value from this run */
  freshWeather: number;
  freshAir: number;
  errors: string[];
};

/**
 * Fetch the current conditions of every place. When a batch fails, its places keep their values from the
 * previous file (their `time` shows how old they are), so one bad request never blanks part of the planet.
 */
export async function collect(previous: WorldFile | null, cities: City[] = CITIES): Promise<CollectResult> {
  const [weather, air] = await Promise.all([fetchWeather(cities), fetchAir(cities)]);
  const places: WorldFile["places"] = {};
  for (const c of cities) {
    const before = previous?.places?.[c.id];
    places[c.id] = {
      weather: weather.values.get(c.id) ?? before?.weather ?? null,
      air: air.values.get(c.id) ?? before?.air ?? null,
    };
  }
  return {
    world: { version: 1, generatedAt: new Date().toISOString(), places },
    freshWeather: weather.values.size,
    freshAir: air.values.size,
    errors: [...weather.errors.map((e) => `weather ${e}`), ...air.errors.map((e) => `air ${e}`)],
  };
}

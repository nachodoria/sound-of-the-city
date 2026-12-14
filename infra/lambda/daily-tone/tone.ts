/**
 * One day's Tone, start to finish: rank every city by how much its weather changed in the last 24 hours, pick the
 * top two (not yesterday's, not the same country), ask Bedrock once for their direction, and return tone.json.
 * Shared by the Lambda (handler.ts) and the local script (scripts/run-tone.ts).
 */
import citiesJson from "../../../public/planet/data/cities.json";
import type { City, Place } from "../world-data/world";
import { CITY_DNA, setTone } from "./agent";
import type { Direction } from "./direction";
import { fetchHistory } from "./history";
import { pickCities, type Ranked } from "./rank";

export const TONE_MODEL_ID = process.env.TONE_MODEL_ID ?? "us.amazon.nova-2-lite-v1:0";

export type ToneCity = Direction & { cityId: string; why: string };
export type ToneFile = { version: 1; date: string; generatedAt: string; cities: ToneCity[] };

const CITIES = (citiesJson as City[]).map(({ id, name, lat, lon }) => ({ id, name, lat, lon }));

export type ToneRun = { tone: ToneFile | null; picks: Ranked[]; turns: number; inputTokens: number; outputTokens: number; errors: string[] };

/**
 * `previous` is yesterday's file (its cities are skipped). With `dryRun`, it ranks and picks but never calls Bedrock.
 * Returns tone: null when nothing could be written (no history, nothing changed, or Bedrock gave nothing usable).
 */
export async function runTone(places: Record<string, Place>, previous: ToneFile | null, opts: { dryRun?: boolean; now?: Date } = {}): Promise<ToneRun> {
  const now = opts.now ?? new Date();
  const { history, errors } = await fetchHistory(CITIES, now.getTime());
  const exclude = new Set(previous?.cities.map((c) => c.cityId) ?? []);
  const picks = pickCities(history, places, (id) => CITY_DNA[id]?.country ?? id, exclude);
  if (!picks.length || opts.dryRun) return { tone: null, picks, turns: 0, inputTokens: 0, outputTokens: 0, errors };

  const r = await setTone({ picks, places, modelId: TONE_MODEL_ID });
  const cities = picks
    .filter((p) => r.directions[p.cityId])
    .map((p) => ({ cityId: p.cityId, why: p.facts[0] ?? "", ...r.directions[p.cityId] }));
  const tone: ToneFile | null = cities.length
    ? { version: 1, date: now.toISOString().slice(0, 10), generatedAt: now.toISOString(), cities }
    : null;
  return { tone, picks, turns: r.turns, inputTokens: r.inputTokens, outputTokens: r.outputTokens, errors };
}

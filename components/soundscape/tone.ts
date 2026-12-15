/**
 * Today's Tone (infra/lambda/daily-tone): once a day a Bedrock agent picks the two cities whose weather changed the
 * most and writes them a title, a line of notes and small nudges to their song. The browser only reads the result,
 * tone.json, next to world.json; nothing here calls Bedrock. Shape and limits mirror
 * infra/lambda/daily-tone/direction.ts, and everything is re-checked here.
 */
import type { GenreId, Instrument } from "./bands";
import type { Feel, HarmonyStyle, Weights } from "./traditions";

export type Direction = {
  title: string;
  note: string;
  genres: Weights<GenreId>;
  feel: Weights<Feel>;
  harmony: Weights<HarmonyStyle>;
  lead: Weights<Instrument>;
  energy: number;
  density: number;
  space: number;
  evidence: string[];
};

export type ToneCity = Direction & { cityId: string; why: string };

export type Tone = { date: string; generatedAt: string; cities: ToneCity[] };

/** A Tone older than this is yesterday's news: the app ignores it (the job runs daily, so this allows one miss). */
const MAX_AGE_MS = 36 * 3_600_000;

const GENRE_IDS: GenreId[] = ["jazzBallad", "bossa", "rock", "lofi", "folk", "chamber", "pop", "nuJazz", "cityPop", "palmwine"];
const FEEL_IDS: Feel[] = ["straight", "lilt", "swing", "triple"];
const HARMONY_IDS: HarmonyStyle[] = ["functional", "modal", "plagal", "royalRoad", "descending"];
const LEAD_IDS: Instrument[] = ["piano", "flute", "saxophone", "cello", "guitarElectric", "harp"];

const num = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function nudges<K extends string>(v: unknown, allowed: K[]): Weights<K> {
  const out: Weights<K> = {};
  if (!v || typeof v !== "object") return out;
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
    if ((allowed as string[]).includes(k)) out[k as K] = num(n, 0.5, 2, 1);
  }
  return out;
}

function parseToneCity(raw: unknown, known: (id: string) => boolean): ToneCity | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const cityId = str(r.cityId, 64);
  const title = str(r.title, 60);
  const note = str(r.note, 200);
  if (!known(cityId) || !title || !note) return null;
  return {
    cityId,
    why: str(r.why, 120),
    title,
    note,
    genres: nudges(r.genres, GENRE_IDS),
    feel: nudges(r.feel, FEEL_IDS),
    harmony: nudges(r.harmony, HARMONY_IDS),
    lead: nudges(r.lead, LEAD_IDS),
    energy: num(r.energy, -0.2, 0.2, 0),
    density: num(r.density, 0.8, 1.2, 1),
    space: num(r.space, -0.15, 0.15, 0),
    evidence: Array.isArray(r.evidence) ? r.evidence.map((e) => str(e, 120)).filter(Boolean).slice(0, 3) : [],
  };
}

/** Checks tone.json. Returns null when it is missing, malformed or too old, so the app simply shows no Tone. */
export function parseTone(raw: unknown, known: (id: string) => boolean, now = Date.now()): Tone | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const generatedAt = str(r.generatedAt, 40);
  const age = now - Date.parse(generatedAt);
  if (!(age >= -3_600_000 && age <= MAX_AGE_MS)) return null;
  const cities = (Array.isArray(r.cities) ? r.cities : []).map((c) => parseToneCity(c, known)).filter((c): c is ToneCity => !!c).slice(0, 2);
  return cities.length ? { date: str(r.date, 10), generatedAt, cities } : null;
}

/**
 * Today's Tone for one city: what the Bedrock agent decides for it for the day. It only nudges the odds the
 * browser's sound engine already uses (live data first, the city's DNA second); it never writes notes. Every value
 * is checked and clamped here, so a bad model answer can't break or take over the music.
 */

export const GENRES = ["jazzBallad", "bossa", "rock", "lofi", "folk", "chamber", "pop", "nuJazz", "cityPop", "palmwine"] as const;
export const FEELS = ["straight", "lilt", "swing", "triple"] as const;
export const HARMONIES = ["functional", "modal", "plagal", "royalRoad", "descending"] as const;
export const LEADS = ["piano", "flute", "saxophone", "cello", "guitarElectric", "harp"] as const;

export type Nudges<K extends string> = Partial<Record<K, number>>;

export type Direction = {
  /** Short headline for the day, e.g. "First rain in a week" */
  title: string;
  /** One sentence of liner notes: what the song leans into and why */
  note: string;
  /** Multipliers on the engine's weights, 0.5–2 (1 = no change) */
  genres: Nudges<(typeof GENRES)[number]>;
  feel: Nudges<(typeof FEELS)[number]>;
  harmony: Nudges<(typeof HARMONIES)[number]>;
  lead: Nudges<(typeof LEADS)[number]>;
  /** Offset on where the tempo sits in the genre's range, −0.2…0.2 */
  energy: number;
  /** Multiplier on how many notes the band plays, 0.8–1.2 */
  density: number;
  /** Offset on room size, −0.15…0.15 */
  space: number;
  /** The facts the agent based this on (shown with the Tone) */
  evidence: string[];
};

const clamp = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;

const text = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";

function nudges<K extends string>(v: unknown, allowed: readonly K[]): Nudges<K> {
  const out: Nudges<K> = {};
  if (!v || typeof v !== "object") return out;
  for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
    if ((allowed as readonly string[]).includes(k)) out[k as K] = Math.round(clamp(n, 0.5, 2, 1) * 100) / 100;
  }
  return out;
}

/** Checks and clamps one direction from the model. Returns null if it is unusable (then the city keeps its own sound). */
export function parseDirection(raw: unknown): Direction | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const title = text(r.title, 60);
  const note = text(r.note, 200);
  if (!title || !note) return null;
  return {
    title,
    note,
    genres: nudges(r.genres, GENRES),
    feel: nudges(r.feel, FEELS),
    harmony: nudges(r.harmony, HARMONIES),
    lead: nudges(r.lead, LEADS),
    energy: Math.round(clamp(r.energy, -0.2, 0.2, 0) * 100) / 100,
    density: Math.round(clamp(r.density, 0.8, 1.2, 1) * 100) / 100,
    space: Math.round(clamp(r.space, -0.15, 0.15, 0) * 100) / 100,
    evidence: Array.isArray(r.evidence) ? r.evidence.map((e) => text(e, 120)).filter(Boolean).slice(0, 3) : [],
  };
}

/** Kept compact (it is sent with every request): allowed keys are listed in one line instead of a property each. */
const nudgeSchema = (keys: readonly string[]) => ({
  type: "object",
  description: `Optional multipliers 0.5–2 for: ${keys.join(", ")}`,
  additionalProperties: { type: "number" },
});

/** JSON schema for one direction, used in the submit tool. */
export const DIRECTION_SCHEMA = {
  type: "object",
  properties: {
    cityId: { type: "string" },
    title: { type: "string" },
    note: { type: "string" },
    genres: nudgeSchema(GENRES),
    feel: nudgeSchema(FEELS),
    harmony: nudgeSchema(HARMONIES),
    lead: nudgeSchema(LEADS),
    energy: { type: "number", description: "-0.2 slower … 0.2 faster" },
    density: { type: "number", description: "0.8 sparse … 1.2 busy" },
    space: { type: "number", description: "-0.15 drier … 0.15 roomier" },
    evidence: { type: "array", items: { type: "string" } },
  },
  required: ["cityId", "title", "note", "evidence"],
};

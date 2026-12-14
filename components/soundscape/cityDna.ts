/**
 * A city's musical identity ("DNA"), built from data for any city: no city is written by hand.
 *
 * Inputs: the city's music region and country tendencies (traditions.ts), its population density (pace of life),
 * coast, climate biome, latitude, elevation, and its name (the rhythm of its syllables seeds the city's motif).
 * Output: weighted pools and ranges, never fixed values. song.ts samples one song per hour from them, and live
 * conditions only reshape the weights. Two cities in one country share a starting point, then diverge through
 * their own data and a city-seeded reshuffle of every weight.
 */
import type { City } from "@/components/planet/types";
import type { GenreId } from "./bands";
import { rand } from "./composer";
import {
  COUNTRY_REGION, COUNTRY_TRAITS, LANGUAGE_CONTRAST, REGIONS,
  type BassInstrument, type ChordInstrument, type Feel, type HarmonyStyle, type LeadInstrument, type RegionId, type Tradition, type Weights,
} from "./traditions";
import type { Scale } from "./theory";

/** Bump to rebuild every cached DNA after changing the rules. */
export const DNA_VERSION = 1;

export type Range = [number, number];

export type CityMotif = {
  /** The name split into syllables, e.g. ["o", "sa", "ka"] */
  syllables: string[];
  /** Note lengths in 16ths, one per syllable: the rhythm cell of the city's hook */
  rhythm: number[];
  /** Scale steps between the cell's notes (first is 0) */
  contour: number[];
  /** Start the hook on an upbeat */
  pickup: boolean;
  /** Where the cell sits against the beat, in 16ths (0 on the beat, 1 or 3 syncopated, 2 on the off-beat) */
  offset: number;
};

export type CityDna = {
  cityId: string;
  version: number;
  region: RegionId;
  genres: Weights<GenreId>;
  feel: Weights<Feel>;
  major: Weights<Scale>;
  minor: Weights<Scale>;
  harmony: Weights<HarmonyStyle>;
  chords: Weights<ChordInstrument>;
  bass: Weights<BassInstrument>;
  lead: Weights<LeadInstrument>;
  ornament: number;
  /** Home pitch class (0 = C): the city's key centre, kept every hour so its songs stay related */
  tonic: number;
  /** Where in a genre's tempo range this city sits (0 slowest, 1 fastest) */
  pace: Range;
  /** How many notes the band plays (0.5 sparse … 1.3 busy) */
  density: Range;
  /** How hard the city leans into its feel's swing */
  swingDepth: Range;
  motif: CityMotif;
  /** Soundscape layers: 0–1 level ranges */
  textures: { sea: Range; hum: Range };
  /** Production: room size, tone, stereo width, tape grit */
  space: Range;
  brightness: Range;
  width: Range;
  grit: Range;
  /** Plain-language notes on where the identity comes from (shown in "why it sounds like this") */
  traits: string[];
};

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));

export function hashText(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Unknown country: pick the music region from the map position. */
function regionFromPosition(lat: number, lon: number): RegionId {
  if (lon < -30) return lat > 24 ? "northAmerica" : lat > 10 ? "caribbean" : lat > -20 ? "latinAmerica" : "southernCone";
  if (lon < 60 && lat > 35) return lon > 25 ? "easternEurope" : lat > 55 ? "nordic" : lat > 44 ? "westernEurope" : "southernEurope";
  if (lon < 60 && lat > 12) return "eastMed";
  if (lon < 60) return lon < 15 && lat > 0 ? "westAfrica" : "eastSouthAfrica";
  if (lon < 90 && lat > 35) return "centralAsia";
  if (lon < 92) return "southAsia";
  if (lat < -10 && lon > 110) return "oceania";
  return lat < 22 ? "southeastAsia" : "eastAsia";
}

function addWeights<K extends string>(a: Weights<K>, b: Weights<K> | undefined, scale = 1): Weights<K> {
  const out: Weights<K> = { ...a };
  for (const [k, v] of Object.entries(b ?? {}) as [K, number][]) out[k] = (out[k] ?? 0) + v * scale;
  return out;
}

function scaleWeights<K extends string>(w: Weights<K>, factors: Weights<K>): Weights<K> {
  const out: Weights<K> = { ...w };
  for (const [k, f] of Object.entries(factors) as [K, number][]) if (out[k] !== undefined) out[k] = out[k]! * f;
  return out;
}

/** City-seeded reshuffle: every weight is multiplied by 0.55–1.45, so neighbours in one country still differ. */
function jitter<K extends string>(w: Weights<K>, seed: number, salt: number): Weights<K> {
  const out: Weights<K> = {};
  Object.keys(w).sort().forEach((k, i) => {
    out[k as K] = w[k as K]! * (0.55 + rand(seed, salt * 97 + i) * 0.9);
  });
  return out;
}

/** Raise weights to a power so a city's favourites stand out: its usual band and feel recur most hours. */
function sharpen<K extends string>(w: Weights<K>, power: number): Weights<K> {
  const out: Weights<K> = {};
  for (const [k, v] of Object.entries(w) as [K, number][]) out[k] = v ** power;
  return out;
}

/** Split a city name into rough syllables (vowel groups with their consonants); good enough for rhythm. */
export function syllables(name: string): string[] {
  const letters = name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");
  const parts = letters.match(/[^aeiouy]*[aeiouy]+(?:[^aeiouy]+$|[^aeiouy](?=[^aeiouy]))?/g) ?? [letters];
  return parts.slice(0, 5);
}

/**
 * The city's hook rhythm from its name: heavy syllables (closing consonant or long vowel) get longer notes, and
 * stress-timed languages exaggerate the difference (higher nPVI), syllable- and mora-timed ones keep it even.
 */
function motifFor(city: City, contrast: number, seed: number): CityMotif {
  let syl = syllables(city.name);
  if (syl.length < 2) syl = [...syl, syl[0] ?? "la"];
  const weights = syl.map((s, i) => {
    const heavy = /[aeiouy]{2}/.test(s) || /[^aeiouy]$/.test(s) ? 1 : 0;
    const stressed = i === 0 ? 1 : 0;
    const long = s.length >= 4 ? 0.3 : 0;
    return (1 + heavy * 0.6 + long + stressed * contrast * 1.4) ** (0.8 + contrast * 2);
  });
  // Two syllables make a 6-step cell (dotted, a beat and a half), three or more an 8- or 12-step one
  const cell = syl.length >= 4 ? 12 : syl.length === 3 ? 8 : 6;
  const total = weights.reduce((a, b) => a + b, 0);
  const rhythm = weights.map((w) => Math.max(1, Math.round((w / total) * cell)));
  // Make the cell add up exactly: take from or give to the longest note
  let diff = cell - rhythm.reduce((a, b) => a + b, 0);
  while (diff !== 0) {
    const i = rhythm.indexOf(Math.max(...rhythm));
    if (diff < 0 && rhythm[i] > 1) { rhythm[i]--; diff++; } else if (diff > 0) { rhythm[i]++; diff--; } else break;
  }
  // Melodic shape from the letters of each syllable: a small step or skip, up or down
  const contour = syl.map((s, i) => (i === 0 ? 0 : (hashText(s + i) % 7) - 3)).map((m) => (Math.abs(m) === 3 && rand(seed, 77) < 0.5 ? Math.sign(m) * 2 : m));
  // Syncopation: where the hook sits against the beat, from the name's letters (stable per city)
  const offset = [0, 0, 1, 2, 3, 2][hashText(city.name) % 6];
  return { syllables: syl, rhythm, contour, pickup: rand(seed, 78) < 0.25 + contrast * 0.35, offset };
}

const BIOME: Record<string, { tradition?: Partial<Tradition>; space: number; brightness: number; note: string }> = {
  tropical: { tradition: { feel: { lilt: 1.3 }, lead: { flute: 1.2 }, chords: { guitarNylon: 1.2 } }, space: 0, brightness: 0.08, note: "tropical: looser, brighter" },
  rainforest: { tradition: { feel: { lilt: 1.3 }, lead: { flute: 1.2 } }, space: 0.1, brightness: 0.04, note: "rainforest: humid, roomy" },
  savanna: { tradition: { feel: { lilt: 1.2 }, chords: { guitarElectric: 1.15 } }, space: -0.05, brightness: 0.08, note: "savanna: warm and open" },
  desert: { tradition: { harmony: { modal: 1.3 } }, space: -0.12, brightness: 0.12, note: "desert: dry and bright" },
  steppe: { tradition: { genres: { folk: 1.2 }, feel: { triple: 1.2 } }, space: 0.05, brightness: 0.02, note: "steppe: wide and galloping" },
  mediterranean: { tradition: { chords: { guitarNylon: 1.2 } }, space: 0, brightness: 0.1, note: "mediterranean: sunny, plucked" },
  temperate: { space: 0, brightness: 0, note: "" },
  boreal: { tradition: { genres: { chamber: 1.4 }, bass: { cello: 1.3 } }, space: 0.2, brightness: -0.08, note: "boreal: cold air, long echoes" },
  polar: { tradition: { genres: { chamber: 1.6 }, bass: { cello: 1.5 }, chords: { harp: 1.4 } }, space: 0.3, brightness: -0.12, note: "polar: vast and glassy" },
  highland: { tradition: { lead: { flute: 1.4 } }, space: 0.15, brightness: 0.05, note: "highland: thin air, breathy" },
};

const cache = new Map<string, CityDna>();

/** The city's DNA, built once per city (and per DNA_VERSION) and cached. */
export function cityDna(city: City): CityDna {
  const cacheKey = `${city.id}@${DNA_VERSION}`;
  const hit = cache.get(cacheKey);
  if (hit) return hit;

  const seed = hashText(`${city.id}|dna`);
  const region = COUNTRY_REGION[city.country] ?? regionFromPosition(city.lat, city.lon);
  const base = REGIONS[region];
  const country = COUNTRY_TRAITS[city.country] ?? {};
  const traits: string[] = [];

  let t: Tradition = {
    genres: addWeights(base.genres, country.genres),
    feel: addWeights(base.feel, country.feel),
    major: addWeights(base.major, country.major),
    minor: addWeights(base.minor, country.minor),
    harmony: addWeights(base.harmony, country.harmony),
    chords: addWeights(base.chords, country.chords),
    bass: addWeights(base.bass, country.bass),
    lead: addWeights(base.lead, country.lead),
    ornament: (base.ornament ?? 0.2) + (country.ornament ?? 0),
  };

  // Pace of life: denser cities walk faster (Bornstein & Bornstein 1976), so they play faster and busier
  const density = clamp((Math.log10(Math.max(50, city.densityPerKm2)) - 2.5) / 1.8);
  t = { ...t, genres: scaleWeights(t.genres, { nuJazz: 0.6 + density, cityPop: 0.6 + density, rock: 0.7 + density * 0.6, pop: 0.8 + density * 0.4, chamber: 1.4 - density * 0.8, folk: 1.4 - density * 0.8 }) };
  traits.push(`${Math.round(city.densityPerKm2).toLocaleString("en-US")} people/km² → ${density > 0.66 ? "quick, busy" : density > 0.33 ? "steady" : "unhurried"} pace`);

  // Coast: flowing, rolling parts and the sea in the background
  if (city.coastal) {
    t = { ...t, chords: scaleWeights(t.chords, { harp: 1.3, guitarNylon: 1.15 }), genres: scaleWeights(t.genres, { bossa: 1.2, folk: 1.1 }) };
    traits.push("on the coast → rolling parts, sea in the background");
  }

  // Climate
  const biome = BIOME[city.biome] ?? BIOME.temperate;
  if (biome.tradition) {
    const b = biome.tradition;
    t = {
      ...t,
      genres: scaleWeights(t.genres, b.genres ?? {}), feel: scaleWeights(t.feel, b.feel ?? {}), harmony: scaleWeights(t.harmony, b.harmony ?? {}),
      chords: scaleWeights(t.chords, b.chords ?? {}), bass: scaleWeights(t.bass, b.bass ?? {}), lead: scaleWeights(t.lead, b.lead ?? {}),
    };
  }
  if (biome.note) traits.push(`climate ${biome.note}`);
  if (city.elevation > 1500) {
    t = { ...t, lead: scaleWeights(t.lead, { flute: 1.3 }) };
    traits.push(`${Math.round(city.elevation)} m up → airy`);
  }

  // The city's own reshuffle of every pool (seeded by the city, so it is stable), then sharpened so the city's
  // favourites dominate: identity comes from what recurs, variety from the rest of the pool
  t = {
    genres: sharpen(jitter(t.genres, seed, 1), 2), feel: sharpen(jitter(t.feel, seed, 2), 1.6),
    major: sharpen(jitter(t.major, seed, 3), 1.5), minor: sharpen(jitter(t.minor, seed, 4), 1.5),
    harmony: sharpen(jitter(t.harmony, seed, 5), 1.6), chords: sharpen(jitter(t.chords, seed, 6), 1.8),
    bass: sharpen(jitter(t.bass, seed, 7), 1.5), lead: sharpen(jitter(t.lead, seed, 8), 2.4),
    ornament: clamp((t.ornament ?? 0.2) * (0.7 + rand(seed, 9) * 0.6), 0, 0.85),
  };

  const contrast = LANGUAGE_CONTRAST[city.country] ?? 0.45;
  const motif = motifFor(city, contrast, seed);
  traits.push(`its name ${motif.syllables.join("-")} → the hook's rhythm`);

  const lat = Math.abs(city.lat);
  const r = (n: number) => rand(seed, 200 + n);
  const range = (center: number, spread: number, min = 0, max = 1): Range => [clamp(center - spread, min, max), clamp(center + spread, min, max)];

  const dna: CityDna = {
    cityId: city.id,
    version: DNA_VERSION,
    region,
    genres: t.genres,
    feel: t.feel,
    major: t.major,
    minor: t.minor,
    harmony: t.harmony,
    chords: t.chords,
    bass: t.bass,
    lead: t.lead,
    ornament: t.ornament ?? 0.2,
    tonic: seed % 12,
    pace: range(0.2 + density * 0.55 + (r(1) - 0.5) * 0.2, 0.15),
    density: range(0.65 + density * 0.35 + (r(2) - 0.5) * 0.2, 0.12, 0.4, 1.3),
    swingDepth: range(0.7 + r(3) * 0.5, 0.12, 0.3, 1.3),
    motif,
    textures: {
      sea: city.coastal ? range(0.45 + r(4) * 0.3, 0.12) : [0, 0],
      hum: range(density * 0.5 + r(5) * 0.15, 0.1),
    },
    space: range(0.4 + biome.space + (lat > 50 ? 0.1 : 0) + (r(6) - 0.5) * 0.2, 0.12),
    brightness: range(biome.brightness + (25 - lat) / 200 + (r(7) - 0.5) * 0.1, 0.05, -0.3, 0.3),
    width: range(0.35 + r(8) * 0.4, 0.1),
    grit: range(r(9) * 0.1 + density * 0.05, 0.03, 0, 0.3),
    traits,
  };
  cache.set(cacheKey, dna);
  return dna;
}

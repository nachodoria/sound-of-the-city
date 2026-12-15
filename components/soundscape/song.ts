/**
 * One song per city per hour, sampled from the city's DNA with a seed of city + hour, so it is new every hour
 * and the same if you reload within the hour. Live conditions reshape the DNA's weights and ranges (rain leans
 * darker, slower and wetter; night thins the band; a busy evening adds notes); they never replace them.
 *
 * Techniques: weighted choice (generative music systems), a Markov chain over chord moves for progressions,
 * and a recurring city motif varied each hour (a leitmotif, as in adaptive game scores).
 */
import { BANDS, GENRES, type Band, type GenreId, type Hit, type Instrument } from "./bands";
import { hashText, type CityDna, type Range } from "./cityDna";
import { rand } from "./composer";
import type { Direction } from "./tone";
import type { Scale } from "./theory";
import type { Feel, HarmonyStyle, Weights } from "./traditions";

/** What the live conditions say, already reduced to a few 0–1 numbers. */
export type SongContext = {
  /** Weather family from moods.ts (Rain, Night, Sky, …) */
  family: string;
  /** The weather's mood wants a minor-feeling mode */
  minor: boolean;
  /** 0 bright day … 1 dark, rainy night */
  darkness: number;
  /** Road traffic, or the usual bustle at this hour */
  busy: number;
  night: boolean;
  wetness: number;
  windy: boolean;
  storm: boolean;
  now: Date;
  /** Today's Tone for this city (third, after live data and the city's DNA), if it is one of the day's two */
  direction?: Direction | null;
};

export type Song = {
  seed: number;
  genre: GenreId;
  band: Band;
  scale: Scale;
  feel: Feel;
  swing: number;
  swingUnit: "8n" | "16n";
  tempo: number;
  progression: number[];
  harmony: HarmonyStyle;
  /** 4-bar melody rhythm built from the city motif */
  phrase: Hit[];
  /** Preferred scale-step move into each phrase note */
  contour: number[];
  motifVariant: string;
  ornament: number;
  density: number;
  textures: { sea: number; hum: number };
  space: number;
  brightness: number;
  width: number;
  grit: number;
};

/** How each weather family leans across genres (multiplies the city's own weights). */
const GENRE_AFFINITY: Record<string, Weights<GenreId>> = {
  Rain: { lofi: 2.5, jazzBallad: 1.8, chamber: 1.5, folk: 1.2, bossa: 0.8, cityPop: 0.8, nuJazz: 0.7, pop: 0.5, rock: 0.4, palmwine: 0.5 },
  Air: { lofi: 2.5, nuJazz: 1.2, rock: 1, jazzBallad: 1 },
  Night: { jazzBallad: 2.5, lofi: 2, chamber: 1.5, cityPop: 1.2, bossa: 1, folk: 0.8, nuJazz: 0.8, pop: 0.4, rock: 0.4, palmwine: 0.6 },
  Storm: { rock: 3, nuJazz: 1.2, chamber: 1 },
  Snow: { chamber: 3, folk: 1.5, jazzBallad: 1.2, lofi: 1 },
  Cold: { chamber: 2.5, folk: 1.5, jazzBallad: 1 },
  Fog: { folk: 2, chamber: 2, lofi: 1.2, jazzBallad: 1 },
  Wind: { folk: 2.5, rock: 1.2, chamber: 1.2 },
  Heat: { bossa: 2.5, palmwine: 2, cityPop: 1.2, pop: 1, lofi: 1 },
  Sky: { pop: 2, cityPop: 1.8, palmwine: 1.5, bossa: 1.5, folk: 1.2, nuJazz: 1, rock: 0.8, chamber: 0.8, lofi: 0.8 },
  City: { nuJazz: 2.5, cityPop: 2, rock: 1.5, pop: 1.2, palmwine: 1, lofi: 0.8 },
};

/** Which feels each genre can carry (a rock song can shuffle, but it won't lilt like a bossa). */
const FEEL_FIT: Record<GenreId, Weights<Feel>> = {
  jazzBallad: { swing: 2, triple: 1.5, straight: 0.3 },
  bossa: { lilt: 2, straight: 1.2 },
  rock: { straight: 2, triple: 0.8 },
  lofi: { lilt: 2, swing: 1.2, straight: 0.5 },
  folk: { straight: 1.5, triple: 1.5, lilt: 0.6 },
  chamber: { straight: 1.5, triple: 1.5 },
  pop: { straight: 1.5, lilt: 1 },
  nuJazz: { lilt: 1.5, swing: 1, straight: 0.6 },
  cityPop: { lilt: 1.5, straight: 1.2 },
  palmwine: { lilt: 1.5, straight: 1.2, triple: 1 },
};

const LEAD_LOW: Record<Instrument, number> = { piano: 67, flute: 67, saxophone: 60, cello: 55, guitarElectric: 59, harp: 67, guitarNylon: 59, bassElectric: 40 };
const LABEL: Record<Instrument, string> = { piano: "piano", flute: "flute", saxophone: "saxophone", cello: "cello", guitarElectric: "electric guitar", harp: "harp", guitarNylon: "nylon guitar", bassElectric: "bass" };

const DARK: Scale[] = ["phrygian", "aeolian", "harmonicMinor", "phrygianDominant", "minorPentatonic"];
const BRIGHT: Scale[] = ["lydian", "major", "majorPentatonic", "mixolydian", "dorian"];

/**
 * Chord moves for each harmonic habit: from a scale degree (0 = home chord) to the next, with weights.
 * Functional harmony falls by fifths (ii–V–I); modal vamps stay near home; plagal rocks I–IV; the "royal road"
 * climbs IV–V–iii–vi; descending lines walk down to the dominant (i–VII–VI–V).
 */
const MOVES: Record<HarmonyStyle, Record<number, [number, number][]>> = {
  functional: { 0: [[3, 2], [5, 2], [1, 1.5]], 1: [[4, 3]], 2: [[5, 2], [3, 1]], 3: [[4, 2], [1, 1.5], [0, 1]], 4: [[0, 3], [5, 1.5]], 5: [[1, 2.5], [3, 1.5]], 6: [[2, 2], [0, 1]] },
  modal: { 0: [[6, 2.5], [3, 2], [0, 1.5], [1, 1]], 1: [[0, 2]], 3: [[0, 2.5], [6, 1]], 6: [[0, 2.5], [3, 1]], 4: [[0, 1]], 2: [[0, 1]], 5: [[0, 1]] },
  plagal: { 0: [[3, 3], [4, 1.5]], 3: [[0, 2.5], [4, 2]], 4: [[3, 2.5], [0, 2]], 1: [[4, 1]], 2: [[3, 1]], 5: [[3, 1]], 6: [[3, 1]] },
  royalRoad: { 0: [[3, 2.5], [5, 1]], 3: [[4, 3]], 4: [[2, 3], [0, 1]], 2: [[5, 3]], 5: [[1, 1.5], [3, 2]], 1: [[4, 2]], 6: [[2, 1]] },
  descending: { 0: [[6, 3], [5, 1]], 6: [[5, 3]], 5: [[4, 3], [3, 1]], 4: [[0, 3]], 3: [[4, 2]], 2: [[5, 1]], 1: [[4, 1]] },
};

/**
 * Live data first, city second: the API-driven weights are cubed, the city's are flattened (normalised, then
 * raised to 0.4). The weather decides which few choices are in play; the city decides between them and breaks ties.
 */
function apiFirst<K extends string>(api: Weights<K>, city: Weights<K>, apiMissing = 0.3): Weights<K> {
  const top = Math.max(...(Object.values(city) as number[]), 1e-6);
  const out: Weights<K> = {};
  for (const [k, w] of Object.entries(city) as [K, number][]) out[k] = (api[k] ?? apiMissing) ** 3 * (w / top) ** 0.4;
  return out;
}

/** The weather family's usual band (from bands.ts) gets a boost for each role; the city's own pool still decides the rest. */
function familyTilt(family: string, role: "chords" | "bass" | "lead"): Weights<Instrument> {
  const band = BANDS[family] ?? BANDS.Sky;
  return { [band[role]]: 1.8 } as Weights<Instrument>;
}

/** Weighted pick from a pool with a seeded 0–1 draw. */
function pick<K extends string>(weights: Weights<K>, draw: number): K {
  const entries = (Object.entries(weights) as [K, number][]).filter(([, w]) => w > 0).sort(([a], [b]) => (a < b ? -1 : 1));
  if (!entries.length) return Object.keys(weights)[0] as K;
  const total = entries.reduce((a, [, w]) => a + w, 0);
  let x = draw * total;
  for (const [k, w] of entries) {
    x -= w;
    if (x <= 0) return k;
  }
  return entries[entries.length - 1][0];
}

function times<K extends string>(a: Weights<K>, b: Weights<K>, missing = 0.6): Weights<K> {
  const out: Weights<K> = {};
  for (const [k, w] of Object.entries(a) as [K, number][]) out[k] = w * (b[k] ?? missing);
  return out;
}

const within = ([lo, hi]: Range, t: number) => lo + (hi - lo) * t;
const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));

function progression(styles: Weights<HarmonyStyle>, style: HarmonyStyle, seed: number): number[] {
  // The chosen habit leads; the city's other habits still contribute a little to every move
  const start = style === "royalRoad" && rand(seed, 400) < 0.6 ? 3 : 0;
  const chords = [start];
  for (let i = 1; i < 4; i++) {
    const from = chords[i - 1];
    const options = new Map<number, number>();
    for (const [s, w] of Object.entries(styles) as [HarmonyStyle, number][]) {
      for (const [to, mw] of MOVES[s][from] ?? [[0, 1]]) options.set(to, (options.get(to) ?? 0) + mw * w * (s === style ? 4 : 0.5));
    }
    if (i === 3 && start === 0) options.delete(0); // don't settle home before the turnaround
    if (from !== 0 || style !== "modal") options.set(from, (options.get(from) ?? 0) * 0.2);
    const weights = Object.fromEntries([...options].filter(([, w]) => w > 0).map(([k, w]) => [String(k), w])) as Weights<string>;
    // A dead end (only "home" was possible, and home is not allowed yet): turn around on the dominant
    chords.push(Object.keys(weights).length ? Number(pick(weights, rand(seed, 401 + i))) : from === 4 ? 3 : 4);
  }
  return chords;
}

/** 4-bar melody rhythm from the city's motif cell, varied by the hour. */
function phraseFromMotif(dna: CityDna, genre: GenreId, seed: number): { phrase: Hit[]; contour: number[]; variant: string } {
  const m = dna.motif;
  const variant = pick({ statement: 3, sequence: 1.5, inversion: 1, augmented: genre === "chamber" || genre === "jazzBallad" || genre === "folk" ? 1.5 : 0.3, displaced: 1 }, rand(seed, 500));
  const stretch = variant === "augmented" ? 1.5 : 1;
  const cell = m.rhythm.map((d) => Math.max(1, Math.round(d * stretch)));
  const cellLength = cell.reduce((a, b) => a + b, 0);
  const busyGenre = GENRES[genre].phrase.length >= 12;
  const offset = (m.offset + (m.pickup ? 2 : 0) + (variant === "displaced" ? 2 : 0)) % 8;
  const phrase: Hit[] = [];
  const contour: number[] = [];
  const sign = variant === "inversion" ? -1 : 1;
  for (let bar = 0; bar < 4; bar++) {
    let pos = bar * 16 + offset;
    const end = bar * 16 + 16;
    if (bar === 3) {
      // Cadence: the cell's first note, then a long held note
      phrase.push({ at: pos, dur: cell[0] }, { at: pos + cell[0], dur: Math.max(4, end - pos - cell[0] - 1) });
      contour.push(m.contour[1] * sign || -1, -1);
      continue;
    }
    const repeats = busyGenre && cellLength <= 8 ? 2 : 1;
    for (let r = 0; r < repeats; r++) {
      cell.forEach((d, i) => {
        if (pos + d > end) return;
        phrase.push({ at: pos, dur: d });
        const lift = variant === "sequence" && bar === 1 && i === 0 ? 2 : 0;
        contour.push(m.contour[i] * sign + lift);
        pos += d;
      });
    }
  }
  return { phrase, contour, variant };
}

/** The song for this city at this hour under these conditions. */
export function sampleSong(dna: CityDna, ctx: SongContext): Song {
  const hourIndex = Math.floor(ctx.now.getTime() / 3_600_000);
  const seed = hashText(`${dna.cityId}|${hourIndex}`);
  const draw = (n: number) => rand(seed, n);

  // Genre: the city's weights, leaned on by the weather family
  // Genre: the weather (API data) leads, the city's taste picks among the weather's genres
  // Today's Tone comes last and is bounded (0.5–2), so it leans within what the weather allows
  const dir = ctx.direction ?? null;
  const genre = pick(times(apiFirst(GENRE_AFFINITY[ctx.family] ?? GENRE_AFFINITY.Sky, dna.genres), dir?.genres ?? {}, 1), draw(1));
  const g = GENRES[genre];

  // Mode: the weather decides minor or major feel; the city decides which mode; darkness leans it darker
  const modes = ctx.minor ? dna.minor : dna.major;
  const modeWeights = Object.fromEntries(
    (Object.entries(modes) as [Scale, number][]).map(([s, w]) => [s, w * (DARK.includes(s) ? 1 + ctx.darkness : BRIGHT.includes(s) ? 1 + (1 - ctx.darkness) * 0.6 : 1)]),
  ) as Weights<Scale>;
  const scale = Object.keys(modeWeights).length ? pick(modeWeights, draw(2)) : ctx.minor ? g.modes.minor : g.modes.major;

  // Feel and swing
  const feel = pick(times(times(dna.feel, FEEL_FIT[genre], 0.15), dir?.feel ?? {}, 1), draw(3));
  const depth = within(dna.swingDepth, draw(4));
  const swing = feel === "straight" ? 0 : feel === "triple" ? 0.67 : feel === "swing" ? clamp(0.5 + 0.12 * depth, 0.45, 0.64) : clamp(0.14 + 0.16 * depth, 0.08, 0.34);
  const swingUnit = feel === "lilt" ? "16n" : "8n";

  // Tempo: the genre's range; position from live bustle and the city's own pace; rain slows it a little
  const pace = within(dna.pace, draw(5));
  // Live traffic (or the hour's usual bustle) leads; the city's pace only nudges it
  const position = clamp(ctx.busy * 0.75 + pace * 0.25 - ctx.wetness * 0.15 + (dir?.energy ?? 0));
  const tempo = Math.round(g.tempo[0] + (g.tempo[1] - g.tempo[0]) * position);

  // Band: the city's instrument pools, nudged by the genre's usual band and by the hour
  const nightTilt = ctx.night ? { piano: 1.3, harp: 1.2, guitarElectric: 0.6, saxophone: 1.2 } : {};
  let chordsPool = apiFirst({ piano: 1, guitarNylon: 1, guitarElectric: 1, harp: 1, ...nightTilt, ...familyTilt(ctx.family, "chords") }, dna.chords, 1);
  if (ctx.storm) chordsPool = { ...chordsPool, guitarElectric: (chordsPool.guitarElectric ?? 0.5) * 4 + 1 };
  if (g.comp.kind === "power") chordsPool = { guitarElectric: 1 };
  if (g.comp.kind === "arp") chordsPool = times(chordsPool, { harp: 1.5, guitarNylon: 1.5, guitarElectric: 1, piano: 0.8 }, 1);
  const chords = pick(chordsPool, draw(6));
  const bassPool = times(apiFirst({ cello: 1, bassElectric: 1, ...familyTilt(ctx.family, "bass") }, dna.bass, 1), g.bass.kind === "hold" ? { cello: 3, bassElectric: 0.5 } : { cello: 0.3, bassElectric: 2 }, 1);
  const bass = pick(bassPool, draw(7));
  const leadPool = apiFirst({ piano: 1, flute: 1, saxophone: 1, cello: 1, guitarElectric: 1, harp: 1, ...nightTilt, ...familyTilt(ctx.family, "lead") }, dna.lead, 1);
  // A different voice on top: the melody never doubles the chord or bass instrument (unless nothing else is left)
  const others = Object.fromEntries(Object.entries(leadPool).filter(([k]) => k !== chords && k !== bass)) as typeof leadPool;
  const lead = pick(times(Object.keys(others).length ? others : leadPool, dir?.lead ?? {}, 1), draw(8));
  const drive = ctx.storm && chords === "guitarElectric";
  const band: Band = {
    genre,
    chords,
    bass,
    lead,
    leadLow: LEAD_LOW[lead],
    drive,
    label: `${LABEL[chords]}, ${LABEL[bass]} and ${LABEL[lead]}`,
  };

  // Harmony: a Markov walk over the city's harmonic habits; rain and night lean on the darker, static ones
  const harmonyWeights = times(dna.harmony, { descending: 1 + ctx.darkness * 0.6, modal: 1 + ctx.darkness * 0.4, functional: 1.2 - ctx.darkness * 0.3, royalRoad: 1.2 - ctx.darkness * 0.3, plagal: 1 }, 1);
  const directedHarmony = times(harmonyWeights, dir?.harmony ?? {}, 1);
  const harmony = pick(directedHarmony, draw(9));
  const chordsInOrder = progression(directedHarmony, harmony, seed);

  const { phrase, contour, variant } = phraseFromMotif(dna, genre, seed);

  // Arrangement density: night thins the band, a busy evening thickens it
  const density = clamp(within(dna.density, draw(10)) * (ctx.night ? 0.75 : 1) * (1 + Math.max(0, ctx.busy - 0.6) * 0.5) * (1 - ctx.wetness * 0.1) * (dir?.density ?? 1), 0.35, 1.35);

  return {
    seed,
    genre,
    band,
    scale,
    feel,
    swing,
    swingUnit,
    tempo,
    progression: chordsInOrder,
    harmony,
    phrase,
    contour,
    motifVariant: variant,
    ornament: clamp(dna.ornament * (0.7 + draw(11) * 0.6) * (scale === "phrygianDominant" ? 1.3 : 1)),
    density,
    textures: {
      sea: within(dna.textures.sea, draw(12)) * (ctx.windy ? 1.25 : 1),
      hum: within(dna.textures.hum, draw(13)) * (0.4 + ctx.busy * 0.8) * (ctx.night ? 0.6 : 1),
    },
    space: clamp(within(dna.space, draw(14)) + ctx.wetness * 0.25 + (ctx.night ? 0.08 : 0) + (dir?.space ?? 0)),
    brightness: within(dna.brightness, draw(15)),
    width: within(dna.width, draw(16)),
    grit: within(dna.grit, draw(17)),
  };
}


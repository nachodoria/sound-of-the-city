import type { City } from "@/components/planet/types";
import { GENRES, SAMPLES, type Band, type GenreId, type Hit } from "./bands";
import { cityDna } from "./cityDna";
import { localClock } from "./localClock";
import { MOOD_BY_ID, pickMood, type Conditions } from "./moods";
import type { Direction } from "./tone";
import { sampleSong } from "./song";
import { keyFor, SCALES, type MusicalKey, type Scale } from "./theory";
import type { Feel, HarmonyStyle } from "./traditions";

// Two things make a city's song. Its DNA (cityDna.ts): a musical identity built from the city's data (music
// region, country, density, coast, climate, name), fixed per city. And the hour: a new song is sampled from that
// DNA every hour (song.ts), with live weather, air quality, traffic and local time reshaping the odds.

export type WeatherInput = {
  condition: string;
  code: number;
  isDay: boolean;
  temperatureC: number;
  humidity?: number;
  cloudCover: number;
  precipitationMm: number;
  snowfallCm: number;
  windKmh: number;
  gustKmh: number;
};

export type AirInput = { usAqi: number | null };

/** Live road traffic around the city centre (world.json, from TomTom). Shares are 0–1. */
export type TrafficInput = { speedRatio: number; congestion: number; slow?: number; heavy: number; jam: number; closed?: number };

/** What live traffic does to the song (null when TomTom has no data for the city). */
export type TrafficSound = {
  congestion: number;
  speedRatio: number;
  /** Share of roads in heavy traffic or jams: drives stop-and-go breaks */
  stopGo: number;
};

/** Audio layers that can be highlighted and muted independently in the sound engine. */
export type MixLayerId = "chords" | "bass" | "lead" | "drums" | "rain" | "wind" | "sea" | "hum";

/** Mix meters shown under "Shape of the mix". */
export type MixMeterId = "traffic" | "energy" | "brightness" | "grit" | "wetness";

/** Structured explanation entry linking one live reading or city trait to the sound it shapes. */
export type RecipeFactor = {
  id: "mood" | "dna" | "hour" | "traffic" | "stopGo" | "air" | "rain" | "wind" | "light" | "sea" | "hum";
  category: "live" | "city";
  label: string;
  input: string;
  effect: string;
  detail: string;
  parts: MixLayerId[];
  meters: MixMeterId[];
};

export type SoundRecipe = {
  cityId: string;
  hasWeather: boolean;
  mood: { id: string; name: string; family: string; style: string };
  band: Band;
  genreLabel: string;
  tempo: number;
  scale: Scale;
  key: MusicalKey;
  /** MIDI note of the key's root in octave 3 */
  rootMidi: number;
  /** Chord roots per bar (0-based scale degrees) */
  progression: number[];
  traffic: TrafficSound | null;
  /** 0–1 controls */
  energy: number;
  brightness: number;
  grit: number;
  wetness: number;
  wind: number;
  rain: number;
  cold: number;
  seed: number;
  localTime: string;
  /** "Why it sounds like this", one line per data source */
  reasons: string[];
  /** Structured entries backing the interactive "Why it sounds like this" explorer */
  factors: RecipeFactor[];
  layers: string[];
  /** This hour's draw from the city's DNA */
  genre: GenreId;
  feel: Feel;
  swing: number;
  swingUnit: "8n" | "16n";
  harmony: HarmonyStyle;
  /** 4-bar melody rhythm from the city motif, and the preferred scale-step move into each note */
  phrase: Hit[];
  contour: number[];
  ornament: number;
  /** 0.35 sparse … 1.35 busy */
  density: number;
  textures: { sea: number; hum: number };
  space: number;
  width: number;
  /** Seed of this hour's song (city + hour) */
  songSeed: number;
  /** Today's Tone headline, note and facts, when this city is one of the day's two */
  tone: { title: string; note: string; evidence: string[] } | null;
};

export type RecipeOverrides = { moodId?: string; direction?: Direction | null };

const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const finite = (v: number | null | undefined, fallback = 0) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** How busy a city usually is at this local hour, 0–1 (used only where there is no traffic data). */
function timeOfDayEnergy(hour: number, weekday: number): number {
  if ((weekday === 5 || weekday === 6) && hour >= 21) return 0.9;
  if (hour < 5) return 0.1;
  if (hour < 7) return 0.35;
  if (hour < 10) return 0.7;
  if (hour < 17) return 0.6;
  if (hour < 20) return 0.85;
  return 0.55;
}

const HARMONY_LABEL: Record<HarmonyStyle, string> = {
  functional: "chords falling by fifths",
  modal: "a modal vamp",
  plagal: "rocking I–IV chords",
  royalRoad: "the climbing IV–V–iii–vi",
  descending: "a descending bass line",
};

function gritLabel(aqi: number): string {
  if (aqi <= 50) return "clean sound";
  if (aqi <= 100) return "a little tape grit";
  if (aqi <= 150) return "hazy, crunchy sound";
  return "heavy distortion";
}

/** Turn a city's live conditions and local time into the controls the engine plays. */
export function createSoundRecipe(
  city: City,
  weather: WeatherInput | null,
  air: AirInput | null,
  trafficInput: TrafficInput | null = null,
  now: Date = new Date(),
  overrides: RecipeOverrides = {},
): SoundRecipe {
  const seed = hash(city.id);
  const clock = localClock(city.tz, city.lat, city.lon, now);
  const usAqi = air && typeof air.usAqi === "number" && Number.isFinite(air.usAqi) ? air.usAqi : null;

  const conditions: Conditions = {
    hasWeather: !!weather,
    code: weather ? finite(weather.code, -1) : -1,
    isDay: weather ? !!weather.isDay : clock.sunElevation > 0,
    temperatureC: finite(weather?.temperatureC, 15),
    humidity: finite(weather?.humidity, 60),
    cloudCover: finite(weather?.cloudCover, 50),
    precipitationMm: Math.max(0, finite(weather?.precipitationMm)),
    snowfallCm: Math.max(0, finite(weather?.snowfallCm)),
    windKmh: Math.max(0, finite(weather?.windKmh)),
    gustKmh: Math.max(0, finite(weather?.gustKmh)),
    usAqi,
    clock,
  };

  const mood = (overrides.moodId && MOOD_BY_ID.get(overrides.moodId)) || pickMood(conditions);

  const traffic: TrafficSound | null =
    trafficInput && Number.isFinite(trafficInput.congestion) && Number.isFinite(trafficInput.speedRatio)
      ? {
          congestion: clamp(trafficInput.congestion),
          speedRatio: clamp(trafficInput.speedRatio),
          stopGo: clamp(finite(trafficInput.heavy) + finite(trafficInput.jam) * 2),
        }
      : null;

  const wind = clamp(Math.max(conditions.windKmh, conditions.gustKmh * 0.65) / 55);
  const rain = clamp(conditions.precipitationMm / 4);
  const snow = clamp(conditions.snowfallCm / 2);
  const fog = conditions.code === 45 || conditions.code === 48;
  const storm = [95, 96, 99].includes(conditions.code);
  const clearSky = clamp(1 - conditions.cloudCover / 100);
  const cold = clamp(-conditions.temperatureC / 20);
  const intensity = clamp(Math.max(rain, snow * 0.7, storm ? 1 : 0, wind * 0.8));

  // Traffic sets the tempo inside the genre's own range (a bossa stays a bossa): empty roads at the bottom,
  // gridlock (about 60% congested) at the top. Without traffic data the local time of day stands in.
  const busy = traffic ? clamp(traffic.congestion / 0.6) : timeOfDayEnergy(clock.hour, clock.weekday);
  const energy = clamp(busy * 0.6 + intensity * 0.4);

  const daylight = clamp((clock.sunElevation + 6) / 30);
  const wetness = clamp(Math.max(rain, snow * 0.6, fog ? 0.5 : 0, conditions.humidity > 85 ? 0.25 : 0));
  const night = !conditions.isDay || clock.sunElevation < -4;

  // This hour's song, sampled from the city's DNA; the live conditions only reshape the odds
  const dna = cityDna(city);
  const song = sampleSong(dna, {
    family: mood.family,
    minor: SCALES[mood.scale].minor,
    darkness: clamp((1 - daylight) * 0.6 + wetness * 0.4 + (fog ? 0.2 : 0)),
    busy,
    night,
    wetness,
    windy: wind > 0.35,
    storm,
    now,
    direction: overrides.direction ?? null,
  });
  const band: Band = song.band;
  const genre = GENRES[song.genre];
  const scale: Scale = song.scale;
  const tempo = song.tempo;
  const [slow, fast] = genre.tempo;

  const brightness = clamp(0.15 + clearSky * 0.4 + daylight * 0.35 + (fog ? -0.2 : 0) + cold * 0.1 + song.brightness, 0.1, 0.95);
  const grit = clamp((usAqi === null ? 0 : (usAqi - 50) / 200) + song.grit);

  const key: MusicalKey = keyFor(dna.tonic, scale);
  const localTime = `${String(clock.hour).padStart(2, "0")}:${String(clock.minute).padStart(2, "0")}`;
  const progression = song.progression;

  const airNote = usAqi === null ? "" : mood.family === "Air" ? `, ${gritLabel(usAqi)}` : "";
  const feelLabel = song.feel === "triple" ? "a lilt in threes" : song.feel === "swing" ? "swung" : song.feel === "lilt" ? "lightly swung" : "straight";
  const lightLabel = daylight > 0.5 ? "daylight" : daylight > 0 ? "twilight" : "dark";
  const toneLabel = brightness > 0.6 ? "bright" : brightness > 0.35 ? "mellow" : "dark";
  const hasRainLayer = rain > 0 || mood.family === "Rain";
  const hasRainReason = rain > 0 || conditions.precipitationMm > 0.2;
  const hasWindLayer = wind > 0.2;
  const hasSeaLayer = song.textures.sea > 0.05;
  const hasHumLayer = song.textures.hum > 0.05;

  const reasons = [`${mood.because(conditions)} → ${mood.name}${airNote} → ${genre.label} on ${band.label}`];
  reasons.push(`${city.name}'s sound: ${dna.traits.join("; ")}`);
  reasons.push(`This hour: ${feelLabel} feel, ${HARMONY_LABEL[song.harmony]}, the hook as a ${song.motifVariant}`);
  reasons.push(
    traffic
      ? `Traffic ${Math.round(traffic.congestion * 100)}% congested, cars at ${Math.round(traffic.speedRatio * 100)}% of normal speed → ${tempo} BPM (${genre.label} runs ${slow}–${fast})`
      : `No live traffic data here → ${tempo} BPM from the time of day (${genre.label} runs ${slow}–${fast})`,
  );
  if (traffic && traffic.stopGo >= 0.12) reasons.push(`Stop-and-go on ${Math.round(traffic.stopGo * 100)}% of roads → the band stops dead on beat 4 now and then`);
  if (usAqi !== null && mood.family !== "Air") reasons.push(`Air quality ${usAqi} → ${gritLabel(usAqi)}`);
  if (hasRainReason) reasons.push(`${conditions.precipitationMm.toFixed(1)} mm of rain → rain on the mix`);
  if (conditions.windKmh >= 20) reasons.push(`Wind ${Math.round(conditions.windKmh)} km/h → wind and filter sweeps`);
  reasons.push(`${localTime} local, ${lightLabel} → ${toneLabel} tone`);

  const coreParts: MixLayerId[] = genre.drums ? ["chords", "bass", "lead", "drums"] : ["chords", "bass", "lead"];
  const factors: RecipeFactor[] = [
    {
      id: "mood",
      category: "live",
      label: "Mood",
      input: mood.because(conditions),
      effect: `${mood.name} · ${genre.label}`,
      detail: `Weather picks the "${mood.name}" mood${airNote}, which leans the mix toward ${genre.label} on ${band.label}.`,
      parts: coreParts,
      meters: ["energy", "wetness"],
    },
    {
      id: "dna",
      category: "city",
      label: `${city.name} DNA`,
      input: dna.traits.length > 0 ? dna.traits[0] : `${city.country} profile`,
      effect: `Key of ${key.name}`,
      detail: `Fixed from ${city.name}'s location, density, coast and name: ${dna.traits.join("; ")}.`,
      parts: [...coreParts, ...(hasSeaLayer ? (["sea"] as MixLayerId[]) : []), ...(hasHumLayer ? (["hum"] as MixLayerId[]) : [])],
      meters: ["brightness", "grit"],
    },
    {
      id: "hour",
      category: "city",
      label: "This hour",
      input: `${localTime} song seed`,
      effect: `${feelLabel} feel`,
      detail: `Every hour samples a fresh arrangement from ${city.name}'s DNA: ${feelLabel} feel, ${HARMONY_LABEL[song.harmony]}, with the hook as a ${song.motifVariant}.`,
      parts: coreParts,
      meters: ["energy"],
    },
    {
      id: "traffic",
      category: "live",
      label: "Traffic",
      input: traffic ? `${Math.round(traffic.congestion * 100)}% congested` : "No live data",
      effect: `${tempo} BPM`,
      detail: traffic
        ? `Cars are moving at ${Math.round(traffic.speedRatio * 100)}% of normal speed, setting the tempo inside ${genre.label}'s ${slow}–${fast} BPM range.`
        : `Without live road data, the local time of day stands in to place the tempo inside ${genre.label}'s ${slow}–${fast} BPM range.`,
      parts: genre.drums ? ["drums", "bass", "chords", "lead"] : ["bass", "chords", "lead"],
      meters: traffic ? ["traffic", "energy"] : ["energy"],
    },
  ];
  if (traffic && traffic.stopGo >= 0.12) {
    factors.push({
      id: "stopGo",
      category: "live",
      label: "Stop-and-go",
      input: `${Math.round(traffic.stopGo * 100)}% heavy / jammed`,
      effect: "Breaks on beat 4",
      detail: "Heavy congestion adds sudden stop-and-go breaks where the whole band drops out on beat 4.",
      parts: coreParts,
      meters: ["traffic", "energy"],
    });
  }
  if (usAqi !== null) {
    factors.push({
      id: "air",
      category: "live",
      label: "Air quality",
      input: `AQI ${Math.round(usAqi)}`,
      effect: gritLabel(usAqi),
      detail: "Higher AQI adds gentle tape saturation and slightly dulls the upper tone on chords and melody.",
      parts: ["chords", "lead"],
      meters: ["grit", "brightness"],
    });
  }
  if (hasRainReason || hasRainLayer) {
    factors.push({
      id: "rain",
      category: "live",
      label: "Rain",
      input: `${conditions.precipitationMm.toFixed(1)} mm/h`,
      effect: hasRainLayer ? "Rain texture & echo" : "Wetter echo",
      detail: "Precipitation layers filtered rain underneath the music and lengthens the echo on the melody.",
      parts: hasRainLayer ? ["rain", "lead"] : ["lead"],
      meters: ["wetness"],
    });
  }
  if (conditions.windKmh >= 20 || hasWindLayer) {
    factors.push({
      id: "wind",
      category: "live",
      label: "Wind",
      input: `${Math.round(conditions.windKmh)} km/h`,
      effect: hasWindLayer ? "Wind sweeps" : "Extra movement",
      detail: "Stronger wind adds sweeping filtered noise beneath the band and raises overall energy.",
      parts: hasWindLayer ? ["wind"] : coreParts,
      meters: ["energy"],
    });
  }
  factors.push({
    id: "light",
    category: "live",
    label: "Light",
    input: `${localTime}, ${lightLabel}`,
    effect: `${toneLabel} tone`,
    detail: "Sun height, cloud cover and fog shape the low-pass filter on chords and melody, brightening clear days and softening nights.",
    parts: ["chords", "lead"],
    meters: ["brightness"],
  });
  if (hasSeaLayer) {
    factors.push({
      id: "sea",
      category: "city",
      label: "Coast",
      input: "Coastal city",
      effect: "Sea texture",
      detail: "Coastal cities layer slow, rolling pink-noise swells underneath the band.",
      parts: ["sea"],
      meters: ["wetness"],
    });
  }
  if (hasHumLayer) {
    factors.push({
      id: "hum",
      category: "city",
      label: "City density",
      input: "Dense urban area",
      effect: "City hum",
      detail: "Denser cities carry a quiet, low ambient hum beneath the instruments.",
      parts: ["hum"],
      meters: ["energy"],
    });
  }

  const layers = [SAMPLES[band.chords].label, SAMPLES[band.bass].label, SAMPLES[band.lead].label];
  if (genre.drums) layers.push("drums");
  if (rain > 0 || conditions.precipitationMm > 0.2) layers.push("rain");
  if (wind > 0.3) layers.push("wind");
  if (song.textures.sea > 0.05) layers.push("sea");

  return {
    cityId: city.id,
    hasWeather: !!weather,
    mood: { id: mood.id, name: mood.name, family: mood.family, style: mood.style },
    band,
    genreLabel: genre.label,
    tempo,
    scale,
    key,
    rootMidi: 48 + key.pitchClass,
    progression,
    traffic,
    energy,
    brightness,
    grit,
    wetness,
    wind,
    rain,
    cold,
    seed,
    localTime,
    reasons,
    factors,
    layers: [...new Set(layers)],
    genre: song.genre,
    feel: song.feel,
    swing: song.swing,
    swingUnit: song.swingUnit,
    harmony: song.harmony,
    phrase: song.phrase,
    contour: song.contour,
    ornament: song.ornament,
    density: song.density,
    textures: song.textures,
    space: song.space,
    width: song.width,
    songSeed: song.seed,
    tone: overrides.direction ? { title: overrides.direction.title, note: overrides.direction.note, evidence: overrides.direction.evidence } : null,
  };
}

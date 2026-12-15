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
  const reasons = [`${mood.because(conditions)} → ${mood.name}${airNote} → ${genre.label} on ${band.label}`];
  reasons.push(`${city.name}'s sound: ${dna.traits.join("; ")}`);
  reasons.push(`This hour: ${song.feel === "triple" ? "a lilt in threes" : song.feel === "swing" ? "swung" : song.feel === "lilt" ? "lightly swung" : "straight"} feel, ${HARMONY_LABEL[song.harmony]}, the hook as a ${song.motifVariant}`);
  reasons.push(
    traffic
      ? `Traffic ${Math.round(traffic.congestion * 100)}% congested, cars at ${Math.round(traffic.speedRatio * 100)}% of normal speed → ${tempo} BPM (${genre.label} runs ${slow}–${fast})`
      : `No live traffic data here → ${tempo} BPM from the time of day (${genre.label} runs ${slow}–${fast})`,
  );
  if (traffic && traffic.stopGo >= 0.12) reasons.push(`Stop-and-go on ${Math.round(traffic.stopGo * 100)}% of roads → the band stops dead on beat 4 now and then`);
  if (usAqi !== null && mood.family !== "Air") reasons.push(`Air quality ${usAqi} → ${gritLabel(usAqi)}`);
  if (rain > 0 || conditions.precipitationMm > 0.2) reasons.push(`${conditions.precipitationMm.toFixed(1)} mm of rain → rain on the mix`);
  if (conditions.windKmh >= 20) reasons.push(`Wind ${Math.round(conditions.windKmh)} km/h → wind and filter sweeps`);
  reasons.push(`${localTime} local, ${daylight > 0.5 ? "daylight" : daylight > 0 ? "twilight" : "dark"} → ${brightness > 0.6 ? "bright" : brightness > 0.35 ? "mellow" : "dark"} tone`);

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

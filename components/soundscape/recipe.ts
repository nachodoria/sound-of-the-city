import type { Biome, City } from "@/components/planet/types";
import { BIOMES, densityTier, type BiomeProfile, type DensityTier } from "./biomes";
import { GROOVES, type Groove, type GrooveId } from "./grooves";
import { localClock } from "./localClock";
import { MOOD_BY_ID, pickMood, type Conditions } from "./moods";
import { cultureFor, type CultureChoice } from "./cultures";
import { cityKey, type MusicalKey, type Scale } from "./theory";

/** The melody instrument follows the weather, not the place. */
export type LeadVoice = "saw" | "mutedPluck" | "glassBell" | "ePiano" | "breathy" | "glacier" | "vibes" | "squarePluck" | "pluck" | "feltPiano";

const MOOD_LEAD: Record<string, LeadVoice> = {
  Storm: "saw", Air: "mutedPluck", Snow: "glassBell", Rain: "ePiano", Fog: "breathy", Wind: "breathy",
  Cold: "glacier", Heat: "vibes", City: "squarePluck", Sky: "pluck", Night: "feltPiano",
};

export const LEAD_LABEL: Record<LeadVoice, string> = {
  saw: "storm synth", mutedPluck: "muted pluck", glassBell: "glass bells", ePiano: "electric piano", breathy: "breathy flute",
  glacier: "glacial bells", vibes: "vibraphone", squarePluck: "square pluck", pluck: "bright pluck", feltPiano: "felt piano",
};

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

export type SoundRecipe = {
  cityId: string;
  hasWeather: boolean;
  mood: { id: string; name: string; family: string; style: string };
  tempo: number;
  scale: Scale;
  key: MusicalKey;
  /** MIDI note of the key's root in octave 3 */
  rootMidi: number;
  grooveId: GrooveId;
  groove: Groove;
  biome: Biome;
  biomeProfile: BiomeProfile;
  coastal: boolean;
  density: DensityTier;
  densityPerKm2: number;
  /** 0–1 controls */
  energy: number;
  brightness: number;
  grit: number;
  wetness: number;
  crowd: number;
  wind: number;
  gust: number;
  rain: number;
  snow: number;
  heat: number;
  cold: number;
  humidity: number;
  clearSky: number;
  seed: number;
  localTime: string;
  /** Melody instrument, chosen by the mood (live data) */
  leadVoice: LeadVoice;
  /** Guest instrument and accents: a small colour, never the song's structure */
  culture: CultureChoice;
  /** "Why it sounds like this": live data first, place traits second */
  reasons: { live: string[]; place: string[] };
  layers: string[];
};

export type RecipeOverrides = { moodId?: string; biome?: Biome };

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

/** How busy a city usually is at this local hour, 0–1. */
function timeOfDayEnergy(hour: number, weekday: number): number {
  const weekendNight = (weekday === 5 || weekday === 6) && hour >= 21;
  if (weekendNight) return 0.95;
  if (hour < 5) return 0.1;
  if (hour < 7) return 0.35;
  if (hour < 10) return 0.7;
  if (hour < 17) return 0.6;
  if (hour < 20) return 0.85;
  return 0.55;
}

function gritLabel(aqi: number): string {
  if (aqi <= 50) return "crystal clear";
  if (aqi <= 100) return "light grit";
  if (aqi <= 150) return "hazy grit";
  return "heavy grit";
}

/** Turn a city, its live conditions and the current time into the controls the engine plays. */
export function createSoundRecipe(
  city: City,
  weather: WeatherInput | null,
  air: AirInput | null,
  now: Date = new Date(),
  overrides: RecipeOverrides = {},
): SoundRecipe {
  const seed = hash(city.id);
  const clock = localClock(city.tz, city.lat, city.lon, now);
  const biome = overrides.biome ?? city.biome ?? "temperate";
  const biomeProfile = BIOMES[biome];
  const density = densityTier(finite(city.densityPerKm2, 3000));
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
    biome,
    coastal: !!city.coastal,
    clock,
  };

  const mood = (overrides.moodId && MOOD_BY_ID.get(overrides.moodId)) || pickMood(conditions);
  const groove = GROOVES[mood.groove];

  const wind = clamp(Math.max(conditions.windKmh, conditions.gustKmh * 0.65) / 55);
  const gust = clamp((conditions.gustKmh - conditions.windKmh) / 40);
  const rain = clamp(conditions.precipitationMm / 4);
  const snow = clamp(conditions.snowfallCm / 2);
  const fog = conditions.code === 45 || conditions.code === 48;
  const storm = [95, 96, 99].includes(conditions.code);
  const clearSky = clamp(1 - conditions.cloudCover / 100);
  const heat = clamp((conditions.temperatureC - 28) / 12);
  const cold = clamp(-conditions.temperatureC / 20);
  const humidity = clamp(conditions.humidity / 100);
  const intensity = clamp(Math.max(rain, snow * 0.7, storm ? 1 : 0, wind * 0.8));
  const crowd = density.crowd;

  const energy = clamp(
    timeOfDayEnergy(clock.hour, clock.weekday) * 0.3 +
      intensity * 0.2 +
      wind * 0.1 +
      crowd * 0.2 +
      clamp((mood.bpm - 60) / 114) * 0.2,
  );
  const tempo = Math.round(clamp(mood.bpm + density.bpmShift + (energy - 0.5) * 8, 56, 180));
  const daylight = clamp((clock.sunElevation + 6) / 30);
  const brightness = clamp(0.15 + clearSky * 0.4 + daylight * 0.35 + (fog ? -0.2 : 0) + cold * 0.1, 0.1, 0.95);
  const aqiGrit = usAqi === null ? 0 : clamp((usAqi - 50) / 200);
  const grit = clamp(aqiGrit + crowd * 0.08);
  const wetness = clamp(Math.max(rain, snow * 0.6, fog ? 0.5 : 0, humidity > 0.85 ? 0.25 : 0));

  const key = cityKey(seed, mood.scale);
  const localTime = `${String(clock.hour).padStart(2, "0")}:${String(clock.minute).padStart(2, "0")}`;

  const leadVoice = MOOD_LEAD[mood.family] ?? "feltPiano";
  const culture = cultureFor(city.id, city.country);

  // Live data decides the song; these lines come first and carry ~80% of the result.
  const airNote = usAqi === null ? "" : mood.family === "Air" ? `, ${gritLabel(usAqi)}` : "";
  const live = [`${mood.because(conditions)} → ${mood.name}${airNote}`];
  live.push(`${mood.family} mood → ${LEAD_LABEL[leadVoice]} lead`);
  if (usAqi !== null && mood.family !== "Air") live.push(`Air quality ${usAqi} → ${gritLabel(usAqi)}`);
  if (conditions.windKmh >= 20) live.push(`Wind ${Math.round(conditions.windKmh)} km/h → filter sweeps`);
  if (heat > 0.15) live.push(`${Math.round(conditions.temperatureC)}°C → heat shimmer`);
  if (cold > 0.15) live.push(`${Math.round(conditions.temperatureC)}°C → glassy, high register`);

  // Place traits only colour it (~20%).
  const place = [
    culture.signature
      ? `${culture.signature.label} → ${culture.guestLabel}`
      : `${culture.label} → ${culture.guestLabel} & ${culture.accentLabel}`,
    `${biomeProfile.label} → ${biomeProfile.textureLabel}`,
    `${Math.round(finite(city.densityPerKm2)).toLocaleString("en-US")} people/km² → ${density.label.toLowerCase()}`,
  ];
  if (city.coastal) place.push("By the sea → waves & dub echoes");

  const layers = [LEAD_LABEL[leadVoice], "pad"];
  if (!groove.beatless) layers.push(groove.logDrum ? "log-drum bass" : "bass", "drums");
  layers.push(culture.guestLabel);
  if (!groove.beatless) layers.push(culture.accentLabel);
  layers.push(biomeProfile.textureLabel);
  if (rain > 0 || conditions.precipitationMm > 0.2) layers.push("rain");
  if (wind > 0.3) layers.push("wind");
  if (city.coastal) layers.push("waves");
  if (crowd >= 0.5) layers.push(crowd >= 0.75 ? "crowd & traffic" : "city hum");

  return {
    cityId: city.id,
    hasWeather: !!weather,
    mood: { id: mood.id, name: mood.name, family: mood.family, style: mood.style },
    tempo,
    scale: mood.scale,
    key,
    rootMidi: 48 + key.pitchClass,
    grooveId: mood.groove,
    groove,
    biome,
    biomeProfile,
    coastal: !!city.coastal,
    density,
    densityPerKm2: finite(city.densityPerKm2),
    energy,
    brightness,
    grit,
    wetness,
    crowd,
    wind,
    gust,
    rain,
    snow,
    heat,
    cold,
    humidity,
    clearSky,
    seed,
    localTime,
    leadVoice,
    culture,
    reasons: { live, place },
    layers,
  };
}

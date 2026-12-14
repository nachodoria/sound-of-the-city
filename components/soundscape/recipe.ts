import type { City } from "@/components/planet/types";
import { bandFor, GENRES, SAMPLES, type Band } from "./bands";
import { localClock } from "./localClock";
import { MOOD_BY_ID, pickMood, type Conditions } from "./moods";
import { cityKey, SCALES, type MusicalKey, type Scale } from "./theory";

// Only live data shapes the music: weather and air quality (Open-Meteo), road traffic (TomTom) and the
// city's local time. The city itself only gives its musical key and its melody hook, so it stays recognisable.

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
};

export type RecipeOverrides = { moodId?: string };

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
  const band = bandFor(mood.family);
  const genre = GENRES[band.genre];
  // The weather's mood decides minor or major; the genre decides which mode of it sounds right
  const scale: Scale = SCALES[mood.scale].minor ? genre.modes.minor : genre.modes.major;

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
  const [slow, fast] = genre.tempo;
  const tempo = Math.round(slow + (fast - slow) * busy ** 0.8);

  const daylight = clamp((clock.sunElevation + 6) / 30);
  const brightness = clamp(0.15 + clearSky * 0.4 + daylight * 0.35 + (fog ? -0.2 : 0) + cold * 0.1, 0.1, 0.95);
  const grit = usAqi === null ? 0 : clamp((usAqi - 50) / 200);
  const wetness = clamp(Math.max(rain, snow * 0.6, fog ? 0.5 : 0, conditions.humidity > 85 ? 0.25 : 0));

  const key = cityKey(seed, scale);
  const localTime = `${String(clock.hour).padStart(2, "0")}:${String(clock.minute).padStart(2, "0")}`;
  const bank = SCALES[scale].minor ? genre.progressions.minor : genre.progressions.major;
  const progression = bank[seed % bank.length];

  const airNote = usAqi === null ? "" : mood.family === "Air" ? `, ${gritLabel(usAqi)}` : "";
  const reasons = [`${mood.because(conditions)} → ${mood.name}${airNote} → ${band.label}`];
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
  };
}

export type WeatherInput = {
  condition: string;
  code: number;
  isDay: boolean;
  temperatureC: number;
  cloudCover: number;
  precipitationMm: number;
  snowfallCm: number;
  windKmh: number;
  gustKmh: number;
};

export type SoundScale = "major" | "dorian" | "pentatonic" | "phrygian" | "lydian";

export type SoundRecipe = {
  mood: string;
  condition: string;
  tempo: number;
  scale: SoundScale;
  rootMidi: number;
  brightness: number;
  density: number;
  wind: number;
  rain: number;
  seed: number;
  layers: string[];
  hasWeather: boolean;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const finite = (value: number, fallback = 0) => (Number.isFinite(value) ? value : fallback);

function hashCityId(cityId: string): number {
  let hash = 2166136261;
  for (let i = 0; i < cityId.length; i++) {
    hash ^= cityId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function classifyWeather(weather: WeatherInput): { mood: string; scale: SoundScale; layers: string[] } {
  const code = weather.code;
  if ((code >= 95 && code <= 99) || code === 96 || code === 99) {
    return { mood: "charged", scale: "phrygian", layers: ["low drone", "wind texture", "slow pulses"] };
  }
  if ((code >= 71 && code <= 77) || (code >= 85 && code <= 86) || weather.snowfallCm > 0) {
    return { mood: "hushed", scale: "pentatonic", layers: ["soft pad", "sparse bells", "snow texture"] };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || weather.precipitationMm > 0) {
    return { mood: "reflective", scale: "dorian", layers: ["warm pad", "muted plucks", "rain texture"] };
  }
  if (code === 45 || code === 48) {
    return { mood: "misty", scale: "dorian", layers: ["soft pad", "distant bells", "air texture"] };
  }
  if (code === 0 || code === 1) {
    return { mood: "open", scale: "lydian", layers: ["warm pad", "glass bells", "slow pulse"] };
  }
  if (code === 2 || code === 3) {
    return { mood: "settled", scale: "major", layers: ["soft pad", "rounded plucks", "slow pulse"] };
  }
  return { mood: "still", scale: "pentatonic", layers: ["soft pad", "sparse bells"] };
}

/** Map a city's current weather to bounded, repeatable musical controls. */
export function createSoundRecipe(cityId: string, weather: WeatherInput | null): SoundRecipe {
  const seed = hashCityId(cityId);
  if (!weather) {
    return {
      mood: "still",
      condition: "weather unavailable",
      tempo: 66,
      scale: "pentatonic",
      rootMidi: 48 + (seed % 12),
      brightness: 0.45,
      density: 0.22,
      wind: 0,
      rain: 0,
      seed,
      layers: ["soft pad", "sparse bells"],
      hasWeather: false,
    };
  }

  const description = classifyWeather(weather);
  const cloudCover = clamp(finite(weather.cloudCover, 50), 0, 100) / 100;
  const wind = clamp(Math.max(finite(weather.windKmh), finite(weather.gustKmh) * 0.65) / 55, 0, 1);
  const rain = clamp(finite(weather.precipitationMm) / 4, 0, 1);
  const snow = clamp(finite(weather.snowfallCm) / 3, 0, 1);
  const energy = clamp(wind * 0.55 + rain * 0.3 + snow * 0.15, 0, 1);
  const daylight = weather.isDay ? 0.16 : 0;
  const brightness = clamp(0.18 + (1 - cloudCover) * 0.62 + daylight, 0.15, 0.95);
  const temperature = finite(weather.temperatureC, 15);
  const octaveShift = temperature >= 25 ? 12 : temperature <= 0 ? -12 : 0;

  return {
    mood: description.mood,
    condition: weather.condition || "current conditions",
    tempo: Math.round(60 + energy * 28),
    scale: description.scale,
    rootMidi: 45 + (seed % 12) + octaveShift,
    brightness,
    density: clamp(0.18 + energy * 0.42, 0.18, 0.6),
    wind,
    rain: clamp(Math.max(rain, snow * 0.45), 0, 1),
    seed,
    layers: description.layers,
    hasWeather: true,
  };
}

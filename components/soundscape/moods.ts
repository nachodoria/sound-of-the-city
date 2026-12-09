import type { Biome } from "@/components/planet/types";
import type { GrooveId } from "./grooves";
import type { LocalClock } from "./localClock";
import type { Scale } from "./theory";

/** Everything a mood rule may look at. Weather fields are null-safe numbers already. */
export type Conditions = {
  hasWeather: boolean;
  code: number;
  isDay: boolean;
  temperatureC: number;
  humidity: number;
  cloudCover: number;
  precipitationMm: number;
  snowfallCm: number;
  windKmh: number;
  gustKmh: number;
  usAqi: number | null;
  biome: Biome;
  coastal: boolean;
  clock: LocalClock;
};

export type Mood = {
  id: string;
  name: string;
  family: string;
  style: string;
  bpm: number;
  scale: Scale;
  groove: GrooveId;
  /** Shown in "why it sounds like this" */
  because: (c: Conditions) => string;
  when: (c: Conditions) => boolean;
};

const has = (code: number, ...codes: number[]) => codes.includes(code);
const isThunder = (c: Conditions) => has(c.code, 95, 96, 99);
const isSnow = (c: Conditions) => (c.code >= 71 && c.code <= 77) || has(c.code, 85, 86) || c.snowfallCm > 0;
const isFreezing = (c: Conditions) => has(c.code, 56, 57, 66, 67);
const isRain = (c: Conditions) => (c.code >= 61 && c.code <= 65) || (c.code >= 80 && c.code <= 82);
const isDrizzle = (c: Conditions) => c.code >= 51 && c.code <= 55;
const isWet = (c: Conditions) => isRain(c) || isDrizzle(c) || isFreezing(c) || isSnow(c) || isThunder(c) || c.precipitationMm > 0.2;
const isFog = (c: Conditions) => has(c.code, 45, 48);
const isClear = (c: Conditions) => has(c.code, 0, 1);
const isOvercast = (c: Conditions) => c.code === 3;
const isWeekday = (c: Conditions) => c.clock.weekday >= 1 && c.clock.weekday <= 5;
const isRushHour = (c: Conditions) => isWeekday(c) && has(c.clock.hour, 7, 8, 17, 18);
const isNight = (c: Conditions) => !c.isDay || c.clock.sunElevation < -4;
const isTropical = (c: Conditions) => c.biome === "rainforest" || c.biome === "savanna" || c.biome === "tropical";
const deg = (c: Conditions) => `${Math.round(c.temperatureC)}°C`;
const time = (c: Conditions) => `${String(c.clock.hour).padStart(2, "0")}:${String(c.clock.minute).padStart(2, "0")} local`;

/** Checked top to bottom; the first match wins. Order is the priority list in docs/sound-design.md. */
export const MOODS: Mood[] = [
  // Storms
  { id: "supercell", name: "Supercell", family: "Storm", style: "neurofunk drum & bass", bpm: 174, scale: "phrygianDominant", groove: "dnb",
    when: (c) => (isThunder(c) && has(c.code, 96, 99)) || c.gustKmh >= 80,
    because: (c) => (c.gustKmh >= 80 ? `Gusts ${Math.round(c.gustKmh)} km/h` : "Thunderstorm with hail") },
  { id: "thunderhead", name: "Thunderhead", family: "Storm", style: "half-time dubstep", bpm: 140, scale: "phrygian", groove: "halftime",
    when: isThunder, because: () => "Thunderstorm overhead" },
  // Air
  { id: "smog-choke", name: "Smog Choke", family: "Air", style: "dark dub, bitcrushed", bpm: 94, scale: "phrygian", groove: "oneDrop",
    when: (c) => (c.usAqi ?? 0) >= 150, because: (c) => `Air quality index ${c.usAqi}: unhealthy` },
  // Snow
  { id: "blizzard", name: "Blizzard", family: "Snow", style: "industrial techno", bpm: 132, scale: "aeolian", groove: "techno",
    when: (c) => isSnow(c) && (has(c.code, 75, 86) || c.snowfallCm >= 1) && c.windKmh >= 30,
    because: (c) => `Heavy snow and ${Math.round(c.windKmh)} km/h wind` },
  { id: "snow-globe", name: "Snow Globe", family: "Snow", style: "lullaby ambient", bpm: 68, scale: "lydian", groove: "ambient",
    when: (c) => isSnow(c) && isNight(c), because: () => "Snow falling at night" },
  { id: "first-snow", name: "First Snow", family: "Snow", style: "music-box ambient", bpm: 76, scale: "majorPentatonic", groove: "ambient",
    when: isSnow, because: () => "Snow falling" },
  { id: "freezing-rain", name: "Freezing Rain", family: "Rain", style: "glitch", bpm: 96, scale: "phrygian", groove: "glitch",
    when: isFreezing, because: () => "Freezing rain" },
  // Rain
  { id: "monsoon", name: "Monsoon", family: "Rain", style: "tribal percussion", bpm: 110, scale: "minorPentatonic", groove: "tribal",
    when: (c) => isTropical(c) && (has(c.code, 65, 82) || c.precipitationMm >= 4),
    because: (c) => `${c.precipitationMm.toFixed(1)} mm of tropical rain` },
  { id: "downpour", name: "Downpour", family: "Rain", style: "half-time bass", bpm: 140, scale: "phrygian", groove: "halftime",
    when: (c) => has(c.code, 65, 82) || c.precipitationMm >= 4, because: (c) => `Heavy rain, ${c.precipitationMm.toFixed(1)} mm` },
  { id: "neon-rain", name: "Neon Rain", family: "Rain", style: "UK garage, 2-step", bpm: 124, scale: "aeolian", groove: "garage",
    when: (c) => isRain(c) && isNight(c), because: () => "Rain on the streets at night" },
  { id: "rainy-cafe", name: "Rainy Café", family: "Rain", style: "jazzy lo-fi", bpm: 90, scale: "dorian", groove: "boomBap",
    when: isRain, because: (c) => `Rain, ${c.precipitationMm.toFixed(1)} mm` },
  { id: "window-drizzle", name: "Window Drizzle", family: "Rain", style: "lo-fi hip hop", bpm: 85, scale: "dorian", groove: "boomBap",
    when: (c) => isDrizzle(c) || c.precipitationMm > 0.2, because: () => "Drizzle" },
  // Fog and haze
  { id: "ghost-harbor", name: "Ghost Harbor", family: "Fog", style: "dark ambient", bpm: 66, scale: "phrygian", groove: "ambient",
    when: (c) => isFog(c) && (c.coastal || isNight(c)), because: (c) => (c.coastal ? "Fog rolling in off the water" : "Fog at night") },
  { id: "fogbound", name: "Fogbound", family: "Fog", style: "ambient dub", bpm: 72, scale: "dorian", groove: "oneDrop",
    when: isFog, because: () => "Fog" },
  { id: "hazy-daze", name: "Hazy Daze", family: "Air", style: "lo-fi, tape wobble", bpm: 98, scale: "aeolian", groove: "boomBap",
    when: (c) => (c.usAqi ?? 0) >= 100, because: (c) => `Air quality index ${c.usAqi}: hazy` },
  // Wind
  { id: "gale-force", name: "Gale Force", family: "Wind", style: "breakbeat", bpm: 128, scale: "dorian", groove: "breakbeat",
    when: (c) => c.windKmh >= 50, because: (c) => `Wind ${Math.round(c.windKmh)} km/h` },
  // Temperature
  { id: "polar-night", name: "Polar Night", family: "Cold", style: "drone", bpm: 60, scale: "aeolian", groove: "ambient",
    when: (c) => isNight(c) && c.temperatureC <= -15, because: (c) => `${deg(c)} in the dark` },
  { id: "heatwave-haze", name: "Heatwave Haze", family: "Heat", style: "slow afro house", bpm: 96, scale: "phrygianDominant", groove: "afroHouse",
    when: (c) => c.isDay && c.temperatureC >= 35, because: (c) => `${deg(c)} heat` },
  { id: "muggy-afternoon", name: "Muggy Afternoon", family: "Heat", style: "amapiano", bpm: 100, scale: "dorian", groove: "amapiano",
    when: (c) => c.isDay && c.temperatureC >= 28 && c.humidity >= 80, because: (c) => `${deg(c)}, ${Math.round(c.humidity)}% humidity` },
  { id: "tropical-night", name: "Tropical Night", family: "Heat", style: "dancehall", bpm: 108, scale: "mixolydian", groove: "dembow",
    when: (c) => isNight(c) && c.temperatureC >= 25, because: (c) => `Still ${deg(c)} after dark` },
  { id: "frostbite-sparkle", name: "Frostbite Sparkle", family: "Cold", style: "glitchy IDM bells", bpm: 110, scale: "majorPentatonic", groove: "glitch",
    when: (c) => isClear(c) && c.temperatureC <= -10, because: (c) => `Clear and ${deg(c)}` },
  // City rhythm (local time)
  { id: "midnight-pulse", name: "Midnight Pulse", family: "City", style: "peak-time techno", bpm: 128, scale: "aeolian", groove: "techno",
    when: (c) => !isWet(c) && ((has(c.clock.weekday, 5, 6) && c.clock.hour >= 22) || (has(c.clock.weekday, 6, 0) && c.clock.hour < 1)),
    because: (c) => `Weekend night, ${time(c)}` },
  { id: "sunday-slowdown", name: "Sunday Slowdown", family: "City", style: "soul, chill", bpm: 88, scale: "major", groove: "downtempo",
    when: (c) => !isWet(c) && c.clock.weekday === 0 && c.clock.hour >= 8 && c.clock.hour < 12, because: (c) => `Sunday morning, ${time(c)}` },
  { id: "grey-commute", name: "Grey Commute", family: "City", style: "minimal techno", bpm: 122, scale: "aeolian", groove: "minimal",
    when: (c) => isRushHour(c) && isOvercast(c), because: (c) => `Overcast rush hour, ${time(c)}` },
  { id: "rush-hour-neon", name: "Rush Hour Neon", family: "City", style: "tech house", bpm: 126, scale: "dorian", groove: "house",
    when: isRushHour, because: (c) => `Rush hour, ${time(c)}` },
  // Sky and time of day
  { id: "sunrise-bloom", name: "Sunrise Bloom", family: "Sky", style: "organic house", bpm: 92, scale: "lydian", groove: "afroHouse",
    when: (c) => c.clock.sunRising && c.clock.sunElevation > -2 && c.clock.sunElevation < 14, because: () => "The sun just came up" },
  { id: "golden-hour", name: "Golden Hour", family: "Sky", style: "balearic", bpm: 104, scale: "mixolydian", groove: "house",
    when: (c) => !c.clock.sunRising && c.clock.sunElevation > -1 && c.clock.sunElevation < 9, because: () => "Last light before sunset" },
  { id: "crisp-morning", name: "Crisp Morning", family: "Sky", style: "melodic house", bpm: 116, scale: "major", groove: "house",
    when: (c) => c.isDay && isClear(c) && c.temperatureC >= 0 && c.temperatureC <= 10 && c.clock.hour >= 6 && c.clock.hour < 12,
    because: (c) => `Clear, ${deg(c)} morning` },
  { id: "breezy-afternoon", name: "Breezy Afternoon", family: "Wind", style: "tropical house", bpm: 115, scale: "mixolydian", groove: "house",
    when: (c) => c.isDay && c.windKmh >= 25, because: (c) => `Breeze at ${Math.round(c.windKmh)} km/h` },
  { id: "blue-sky-drive", name: "Blue Sky Drive", family: "Sky", style: "nu-disco", bpm: 118, scale: "major", groove: "disco",
    when: (c) => c.isDay && isClear(c), because: () => "Clear blue sky" },
  { id: "cloud-drift", name: "Cloud Drift", family: "Sky", style: "deep house", bpm: 112, scale: "mixolydian", groove: "house",
    when: (c) => c.isDay && c.code === 2, because: (c) => `Partly cloudy, ${Math.round(c.cloudCover)}% cover` },
  { id: "soft-overcast", name: "Soft Overcast", family: "Sky", style: "lo-fi house", bpm: 100, scale: "dorian", groove: "house",
    when: (c) => c.isDay, because: () => "Overcast" },
  // Night
  { id: "3am-afterglow", name: "3 AM Afterglow", family: "Night", style: "ambient", bpm: 70, scale: "minorPentatonic", groove: "ambient",
    when: (c) => c.clock.hour >= 1 && c.clock.hour < 5, because: (c) => `${time(c)}, the city is asleep` },
  { id: "starlit", name: "Starlit", family: "Night", style: "downtempo", bpm: 84, scale: "lydian", groove: "downtempo",
    when: (c) => isClear(c), because: () => "Clear night sky" },
  { id: "velvet-night", name: "Velvet Night", family: "Night", style: "trip-hop", bpm: 88, scale: "aeolian", groove: "tripHop",
    when: () => true, because: () => "Cloudy night" },
];

export const MOOD_BY_ID = new Map(MOODS.map((m) => [m.id, m]));

export function pickMood(c: Conditions): Mood {
  return MOODS.find((m) => m.when(c)) ?? MOODS[MOODS.length - 1];
}

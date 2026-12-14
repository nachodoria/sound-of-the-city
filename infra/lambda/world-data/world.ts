/**
 * world.json: the conditions of every place on the planet, rewritten every hour by the world data job.
 * The browser downloads it once and looks places up by city id (the ids in public/planet/data/cities.json).
 * A sound recipe per place will be added next to these fields when the composer lands.
 */
export type WorldFile = {
  version: 1;
  /** When this file was written (ISO 8601, UTC) */
  generatedAt: string;
  places: Record<string, Place>;
};

export type Place = {
  /** null only if this place has never been fetched successfully */
  weather: Weather | null;
  air: Air | null;
  /** Road traffic around the city centre. Missing from files written before traffic was added; null if TomTom has no coverage or no key is set. */
  traffic?: Traffic | null;
};

export type Weather = {
  /** Observation time (ISO 8601, UTC). Older than the file when the last fetch failed and a previous value was kept. */
  time: string;
  /** Plain words for the WMO weather code, like "light snow" */
  condition: string;
  /** WMO weather code */
  code: number;
  isDay: boolean;
  temperatureC: number;
  feelsLikeC: number;
  humidity: number;
  cloudCover: number;
  precipitationMm: number;
  snowfallCm: number;
  windKmh: number;
  gustKmh: number;
};

export type Air = {
  time: string;
  /** US AQI, 0–500 (lower is cleaner) */
  usAqi: number | null;
  /** European AQI, 0–100+ */
  europeanAqi: number | null;
  pm25: number | null;
  pm10: number | null;
  no2: number | null;
  ozone: number | null;
};

/**
 * Road traffic within 12 km of the city centre, read from a TomTom flow tile. The shares split the major roads
 * on the tile by speed against their free-flow speed and add up to 1.
 */
export type Traffic = {
  time: string;
  /** Average speed as a share of free-flow speed: 1 is empty roads, near 0 is gridlock */
  speedRatio: number;
  /** Share of road not flowing freely (below 75% of free-flow speed), 0–1 */
  congestion: number;
  /** ≥ 75% of free-flow speed */
  free: number;
  /** 35–75% */
  slow: number;
  /** 15–35% */
  heavy: number;
  /** < 15% */
  jam: number;
  closed: number;
  /** Road pixels measured; more means a denser road network on the tile */
  roadPixels: number;
};

export type City = { id: string; name: string; lat: number; lon: number };

/** A city the listener can pick. `id` is the stable key for the soundtrack lookup. */
export type Biome =
  | "rainforest"
  | "savanna"
  | "desert"
  | "mediterranean"
  | "temperate"
  | "steppe"
  | "boreal"
  | "polar"
  | "highland"
  | "tropical";

export type City = {
  id: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  tz: string;
  /** Traits from scripts/tag-cities.mjs, used by the sound engine */
  biome: Biome;
  coastal: boolean;
  elevation: number;
  densityPerKm2: number;
};
export type Country = { index: number; id: string; name: string };

export type PlanetPoint = {
  lat: number;
  lon: number;
  /** Nearest city marker under the pointer, or null */
  city: City | null;
  /** null over the ocean */
  country: Country | null;
  isDay: boolean;
  /** Local apparent solar time, "HH:MM" */
  solarTime: string;
  /** Degrees above (positive) or below (negative) the horizon */
  sunAltitude: number;
};

export type PixelPlanetOptions = {
  /** URL of the folder holding models/, shaders/ and data/. Default "/planet/". */
  assetBase?: string;
  /** Fired when the pointer moves onto a different city (or off one). Use it for the audio preview. */
  onHover?: (p: PlanetPoint | null) => void;
  /** Fired when a city is clicked, tapped or selected with select(). */
  onSelect?: (p: PlanetPoint & { city: City }) => void;
  /** Fired when the selection is cleared: a click away from the cities, Escape, or select(null). */
  onDeselect?: () => void;
  /** Fired once if an asset fails to load. */
  onError?: (err: Error) => void;
  /** Size of one art pixel in CSS pixels. Overrides artResolution. */
  pixelSize?: number;
  /** About how many art pixels span the shorter side of the view. Default 900. Art pixels are always a whole
   *  number of device pixels (at least 2 on high-density screens) so they stay sharp. */
  artResolution?: number;
  autoSpin?: boolean;
  /** Zoom down to the horizon when a city is selected. Default true. */
  zoomOnSelect?: boolean;
  /** Show the small name tag on the hovered or selected city. Default true. */
  showTag?: boolean;
  /** 0..1 share of the sky with cloud. Default 0.38. */
  cloudCover?: number;
  /** 0..1 opacity of thick cloud. Default 0.7. */
  cloudOpacity?: number;
};

export type PixelPlanet = {
  /** Resolves when the globe model, its textures and the shaders are loaded and the planet is drawn. */
  ready: Promise<void>;
  /** Shift the clock by minutes from now (0 = live). */
  setTimeOffset: (minutes: number) => void;
  getDate: () => Date;
  /** Select a city by id and zoom in on it; null clears the selection and zooms back out. */
  select: (cityId: string | null) => void;
  /** Keep a small "Today's Tone" tag beside these cities (up to two) while they face the viewer. */
  setFeatured: (cityIds: string[]) => void;
  /** Turn the planet so a place faces the viewer. */
  focus: (lat: number, lon: number) => void;
  dispose: () => void;
};

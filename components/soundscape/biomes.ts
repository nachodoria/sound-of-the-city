import type { Biome } from "@/components/planet/types";

export type Texture = "insects" | "dryWind" | "sandHiss" | "cicadas" | "birds" | "wideWind" | "iceCreak" | "frost" | "thinAir" | "surf";

/** Biome = nature: the background sounds and the size of the space. Instruments come from mood and culture. */
export type BiomeProfile = {
  label: string;
  /** Short line for the panel */
  description: string;
  texture: Texture;
  textureLabel: string;
  /** Reverb decay in seconds and wet mix */
  reverbDecay: number;
  reverbWet: number;
  /** Echo character */
  delay: "short" | "long" | "pingPong" | "dub";
  stereoWidth: number;
};

export const BIOMES: Record<Biome, BiomeProfile> = {
  rainforest: {
    label: "Rainforest", description: "humid, alive, polyrhythmic",
    texture: "insects", textureLabel: "insects & birds", reverbDecay: 3.5, reverbWet: 0.3, delay: "short", stereoWidth: 0.6,
  },
  savanna: {
    label: "Savanna", description: "warm, open, grounded",
    texture: "dryWind", textureLabel: "dry grass wind", reverbDecay: 2.2, reverbWet: 0.22, delay: "short", stereoWidth: 0.55,
  },
  desert: {
    label: "Desert", description: "dry, vast, shimmering",
    texture: "sandHiss", textureLabel: "sand hiss", reverbDecay: 6, reverbWet: 0.32, delay: "long", stereoWidth: 0.8,
  },
  mediterranean: {
    label: "Mediterranean", description: "sunlit, warm, close",
    texture: "cicadas", textureLabel: "cicadas", reverbDecay: 1.8, reverbWet: 0.2, delay: "short", stereoWidth: 0.5,
  },
  temperate: {
    label: "Temperate forest", description: "soft, green, familiar",
    texture: "birds", textureLabel: "birdsong", reverbDecay: 2.6, reverbWet: 0.25, delay: "short", stereoWidth: 0.5,
  },
  steppe: {
    label: "Steppe", description: "wide, windswept, droning",
    texture: "wideWind", textureLabel: "open wind", reverbDecay: 4, reverbWet: 0.28, delay: "long", stereoWidth: 1,
  },
  boreal: {
    label: "Boreal forest", description: "cold, still, resonant",
    texture: "iceCreak", textureLabel: "creaking ice", reverbDecay: 5.5, reverbWet: 0.35, delay: "long", stereoWidth: 0.7,
  },
  polar: {
    label: "Polar", description: "glacial, near-silent",
    texture: "frost", textureLabel: "frozen crackle", reverbDecay: 9, reverbWet: 0.45, delay: "long", stereoWidth: 0.9,
  },
  highland: {
    label: "Highland", description: "thin air, echoing valleys",
    texture: "thinAir", textureLabel: "thin mountain air", reverbDecay: 5, reverbWet: 0.3, delay: "pingPong", stereoWidth: 0.85,
  },
  tropical: {
    label: "Tropical island", description: "bright, breezy, bouncing",
    texture: "surf", textureLabel: "surf", reverbDecay: 2, reverbWet: 0.22, delay: "dub", stereoWidth: 0.7,
  },
};

export type DensityTier = {
  id: "open" | "suburban" | "urban" | "dense" | "hyperdense";
  label: string;
  /** 0–1, drives crowd noise, layer count and hat speed */
  crowd: number;
  bpmShift: number;
  /** Hat subdivision: 8 = 8ths, 16 = 16ths, 32 = rolls */
  hatRate: 8 | 16 | 32;
  swingScale: number;
  /** Max simultaneous melodic layers */
  voices: number;
};

export function densityTier(perKm2: number): DensityTier {
  if (perKm2 < 1500) return { id: "open", label: "Open", crowd: 0.05, bpmShift: -4, hatRate: 8, swingScale: 1.3, voices: 3 };
  if (perKm2 < 4000) return { id: "suburban", label: "Suburban", crowd: 0.25, bpmShift: -1, hatRate: 8, swingScale: 1.1, voices: 4 };
  if (perKm2 < 8000) return { id: "urban", label: "Urban", crowd: 0.5, bpmShift: 0, hatRate: 16, swingScale: 1, voices: 5 };
  if (perKm2 < 15000) return { id: "dense", label: "Dense", crowd: 0.75, bpmShift: 3, hatRate: 16, swingScale: 0.8, voices: 6 };
  return { id: "hyperdense", label: "Hyperdense", crowd: 1, bpmShift: 6, hatRate: 32, swingScale: 0.5, voices: 7 };
}

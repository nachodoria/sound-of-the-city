import type { Biome } from "@/components/planet/types";

export type LeadVoice = "marimba" | "kalimba" | "oud" | "nylon" | "feltPiano" | "throat" | "glassBell" | "glacier" | "panFlute" | "steelDrum";
export type PercVoice = "logDrum" | "djembe" | "frameDrum" | "cajon" | "brush" | "gallop" | "click" | "none" | "highTom" | "bongo";
export type Texture = "insects" | "dryWind" | "sandHiss" | "cicadas" | "birds" | "wideWind" | "iceCreak" | "frost" | "thinAir" | "surf";

export type BiomeProfile = {
  label: string;
  /** Short line for the panel */
  description: string;
  lead: LeadVoice;
  leadLabel: string;
  perc: PercVoice;
  percLabel: string;
  /** Biome percussion pattern, 16ths */
  percPattern: string;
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
    lead: "marimba", leadLabel: "marimba", perc: "logDrum", percLabel: "log drums", percPattern: "x..x..x..x.x..x.",
    texture: "insects", textureLabel: "insects & birds", reverbDecay: 3.5, reverbWet: 0.3, delay: "short", stereoWidth: 0.6,
  },
  savanna: {
    label: "Savanna", description: "warm, open, grounded",
    lead: "kalimba", leadLabel: "kalimba", perc: "djembe", percLabel: "hand drums", percPattern: "x..x.x..x..x.x..",
    texture: "dryWind", textureLabel: "dry grass wind", reverbDecay: 2.2, reverbWet: 0.22, delay: "short", stereoWidth: 0.55,
  },
  desert: {
    label: "Desert", description: "dry, vast, shimmering",
    lead: "oud", leadLabel: "plucked lute", perc: "frameDrum", percLabel: "frame drum", percPattern: "x.....x...x.x...",
    texture: "sandHiss", textureLabel: "sand hiss", reverbDecay: 6, reverbWet: 0.32, delay: "long", stereoWidth: 0.8,
  },
  mediterranean: {
    label: "Mediterranean", description: "sunlit, warm, close",
    lead: "nylon", leadLabel: "nylon guitar", perc: "cajon", percLabel: "cajón", percPattern: "x..x..x.x..x..x.",
    texture: "cicadas", textureLabel: "cicadas", reverbDecay: 1.8, reverbWet: 0.2, delay: "short", stereoWidth: 0.5,
  },
  temperate: {
    label: "Temperate forest", description: "soft, green, familiar",
    lead: "feltPiano", leadLabel: "felt piano", perc: "brush", percLabel: "brushes", percPattern: "..x...x...x...x.",
    texture: "birds", textureLabel: "birdsong", reverbDecay: 2.6, reverbWet: 0.25, delay: "short", stereoWidth: 0.5,
  },
  steppe: {
    label: "Steppe", description: "wide, windswept, droning",
    lead: "throat", leadLabel: "throat drone", perc: "gallop", percLabel: "galloping toms", percPattern: "x.xx..x.xx..x.xx",
    texture: "wideWind", textureLabel: "open wind", reverbDecay: 4, reverbWet: 0.28, delay: "long", stereoWidth: 1,
  },
  boreal: {
    label: "Boreal forest", description: "cold, still, resonant",
    lead: "glassBell", leadLabel: "glass bells", perc: "click", percLabel: "wood clicks", percPattern: "....x.......x..x",
    texture: "iceCreak", textureLabel: "creaking ice", reverbDecay: 5.5, reverbWet: 0.35, delay: "long", stereoWidth: 0.7,
  },
  polar: {
    label: "Polar", description: "glacial, near-silent",
    lead: "glacier", leadLabel: "glacial bells", perc: "none", percLabel: "no percussion", percPattern: "................",
    texture: "frost", textureLabel: "frozen crackle", reverbDecay: 9, reverbWet: 0.45, delay: "long", stereoWidth: 0.9,
  },
  highland: {
    label: "Highland", description: "thin air, echoing valleys",
    lead: "panFlute", leadLabel: "pan flute", perc: "highTom", percLabel: "high toms", percPattern: "x...x.x.....x...",
    texture: "thinAir", textureLabel: "thin mountain air", reverbDecay: 5, reverbWet: 0.3, delay: "pingPong", stereoWidth: 0.85,
  },
  tropical: {
    label: "Tropical island", description: "bright, breezy, bouncing",
    lead: "steelDrum", leadLabel: "steel drum", perc: "bongo", percLabel: "bongos", percPattern: "x.xx..x.x.xx..x.",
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

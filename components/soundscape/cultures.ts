/**
 * Musical culture: a light "inspired by" colour on top of the live music.
 *
 * Rule (docs/sound-design.md): culture never changes what a song is. Tempo, groove, key, scale, chords,
 * energy and effects all come from live data (weather, air, local time). Culture only adds a guest
 * instrument that answers the melody now and then, a quiet percussion accent, and the notes it prefers
 * within the song's own scale. All place traits together (culture, biome, density) stay near 20% of the mix.
 */

export type GuestVoice =
  | "kora" | "mbira" | "oud" | "sitar" | "koto" | "gamelan" | "dombra" | "strings" | "flamencoGuitar"
  | "accordion" | "charango" | "steelPan" | "slideGuitar" | "ukulele" | "bandoneon" | "tres" | "brass" | "cityPopKeys";

export type AccentVoice = "bell" | "talkingDrum" | "darbuka" | "tabla" | "taiko" | "gong" | "frameDrum" | "rimshot" | "palmas" | "clave" | "woodblock" | "shaker";

export type Culture = {
  id: string;
  label: string;
  guest: GuestVoice;
  guestLabel: string;
  accent: AccentVoice;
  accentLabel: string;
  /** Accent rhythm, 16ths ("x" hit) */
  accentPattern: string;
  /** Preferred scale degrees for the guest's phrases (indices into the song's own scale) */
  favourDegrees: number[];
};

export type Signature = { label: string; guest?: GuestVoice; guestLabel?: string; accentPattern?: string; accent?: AccentVoice };

const REGIONS: Record<string, Culture> = {
  westAfrica: { id: "westAfrica", label: "West & Central Africa", guest: "kora", guestLabel: "kora-style harp", accent: "talkingDrum", accentLabel: "talking drum", accentPattern: "x.x.xx.x.x.x....", favourDegrees: [0, 1, 2, 4] },
  eastAfrica: { id: "eastAfrica", label: "East & Southern Africa", guest: "mbira", guestLabel: "mbira", accent: "shaker", accentLabel: "shaker", accentPattern: "x.xxx.xxx.xxx.x.", favourDegrees: [0, 2, 4, 5] },
  middleEast: { id: "middleEast", label: "North Africa & Middle East", guest: "oud", guestLabel: "oud", accent: "darbuka", accentLabel: "darbuka", accentPattern: "x..x..x.x..x....", favourDegrees: [0, 1, 3, 4] },
  southAsia: { id: "southAsia", label: "South Asia", guest: "sitar", guestLabel: "sitar-style pluck", accent: "tabla", accentLabel: "tabla", accentPattern: "x.x..x.xx.x..x..", favourDegrees: [0, 1, 4, 5] },
  eastAsia: { id: "eastAsia", label: "East Asia", guest: "koto", guestLabel: "koto-style pluck", accent: "taiko", accentLabel: "taiko", accentPattern: "x.......x...x...", favourDegrees: [0, 1, 3, 4] },
  southeastAsia: { id: "southeastAsia", label: "Southeast Asia", guest: "gamelan", guestLabel: "gamelan metallophone", accent: "gong", accentLabel: "gong", accentPattern: "x...............", favourDegrees: [0, 1, 2, 4] },
  centralAsia: { id: "centralAsia", label: "Central Asia & Caucasus", guest: "dombra", guestLabel: "dombra-style pluck", accent: "frameDrum", accentLabel: "frame drum", accentPattern: "x.xx..x.xx..x...", favourDegrees: [0, 2, 3, 4] },
  westEurope: { id: "westEurope", label: "Western & Northern Europe", guest: "strings", guestLabel: "string section", accent: "rimshot", accentLabel: "rimshot", accentPattern: "....x.......x...", favourDegrees: [0, 2, 4, 6] },
  southEurope: { id: "southEurope", label: "Southern Europe", guest: "flamencoGuitar", guestLabel: "nylon guitar", accent: "palmas", accentLabel: "palmas", accentPattern: "..x..x..x.x.x...", favourDegrees: [0, 1, 2, 4] },
  eastEurope: { id: "eastEurope", label: "Eastern Europe & Balkans", guest: "accordion", guestLabel: "accordion", accent: "frameDrum", accentLabel: "frame drum", accentPattern: "x.x.x..x.x.x....", favourDegrees: [0, 2, 3, 4] },
  latinAmerica: { id: "latinAmerica", label: "Latin America", guest: "charango", guestLabel: "charango", accent: "clave", accentLabel: "clave", accentPattern: "x..x..x...x.x...", favourDegrees: [0, 2, 4, 5] },
  caribbean: { id: "caribbean", label: "Caribbean", guest: "steelPan", guestLabel: "steel pan", accent: "woodblock", accentLabel: "woodblock", accentPattern: "...x..x....x..x.", favourDegrees: [0, 2, 4, 5] },
  northAmerica: { id: "northAmerica", label: "North America", guest: "slideGuitar", guestLabel: "slide guitar", accent: "rimshot", accentLabel: "rimshot", accentPattern: "....x.......x...", favourDegrees: [0, 2, 3, 4] },
  oceania: { id: "oceania", label: "Oceania", guest: "ukulele", guestLabel: "ukulele", accent: "shaker", accentLabel: "shaker", accentPattern: "x.x.x.x.x.x.x.x.", favourDegrees: [0, 2, 4, 5] },
};

const COUNTRY_REGION: Record<string, keyof typeof REGIONS> = {};
const assign = (region: keyof typeof REGIONS, countries: string[]) => countries.forEach((c) => (COUNTRY_REGION[c] = region));
assign("westAfrica", ["Nigeria", "Ghana", "Senegal", "Mali", "Côte d'Ivoire", "DR Congo", "Angola"]);
assign("eastAfrica", ["Kenya", "Uganda", "Tanzania", "Ethiopia", "South Africa", "Madagascar"]);
assign("middleEast", ["Egypt", "Morocco", "Algeria", "Tunisia", "Lebanon", "Jordan", "Iraq", "Iran", "Saudi Arabia", "United Arab Emirates", "Qatar", "Israel", "Türkiye"]);
assign("southAsia", ["India", "Pakistan", "Bangladesh", "Nepal", "Sri Lanka"]);
assign("eastAsia", ["Japan", "South Korea", "China", "Taiwan"]);
assign("southeastAsia", ["Thailand", "Vietnam", "Malaysia", "Singapore", "Indonesia", "Philippines"]);
assign("centralAsia", ["Kazakhstan", "Uzbekistan", "Mongolia", "Georgia"]);
assign("westEurope", ["United Kingdom", "Ireland", "France", "Germany", "Netherlands", "Belgium", "Switzerland", "Austria", "Denmark", "Sweden", "Norway", "Finland", "Iceland"]);
assign("southEurope", ["Spain", "Portugal", "Italy", "Greece"]);
assign("eastEurope", ["Poland", "Czechia", "Hungary", "Serbia", "Bulgaria", "Romania", "Ukraine", "Russia"]);
assign("latinAmerica", ["Mexico", "Guatemala", "Costa Rica", "Panama", "Colombia", "Venezuela", "Ecuador", "Peru", "Bolivia", "Chile", "Argentina", "Uruguay", "Paraguay", "Brazil"]);
assign("caribbean", ["Cuba", "Jamaica", "Puerto Rico", "Dominican Republic", "Haiti"]);
assign("northAmerica", ["United States", "Canada"]);
assign("oceania", ["Australia", "New Zealand"]);

/** Cities famous for a sound get one hallmark of it, still at culture's small share. */
const SIGNATURES: Record<string, Signature> = {
  detroit: { label: "Detroit techno", guest: "strings", guestLabel: "techno strings", accent: "rimshot", accentPattern: "..x...x...x...x." },
  chicago: { label: "Chicago house", guest: "cityPopKeys", guestLabel: "house piano", accent: "clave", accentPattern: "..x...x...x...x." },
  "new-orleans": { label: "New Orleans brass", guest: "brass", guestLabel: "brass band", accent: "rimshot", accentPattern: "x..x..x.x..x..x." },
  nashville: { label: "Nashville slide guitar", guest: "slideGuitar", guestLabel: "slide guitar" },
  berlin: { label: "Berlin techno", guest: "strings", guestLabel: "dark techno pads", accent: "rimshot", accentPattern: "..x...x...x...x." },
  london: { label: "London UK garage", guest: "cityPopKeys", guestLabel: "garage organ stabs", accent: "shaker", accentPattern: "..x.x...x.x...x." },
  kingston: { label: "Kingston reggae", guest: "cityPopKeys", guestLabel: "reggae skank", accent: "rimshot", accentPattern: "....x.......x..." },
  havana: { label: "Havana son", guest: "tres", guestLabel: "tres guitar", accent: "clave", accentPattern: "x..x..x...x.x..." },
  "rio-de-janeiro": { label: "Rio bossa nova", guest: "flamencoGuitar", guestLabel: "bossa guitar", accent: "shaker", accentPattern: "x..x..x...x..x.." },
  "buenos-aires": { label: "Buenos Aires tango", guest: "bandoneon", guestLabel: "bandoneón", accent: "woodblock", accentPattern: "x..x..x.x......." },
  montevideo: { label: "Montevideo tango", guest: "bandoneon", guestLabel: "bandoneón", accent: "woodblock", accentPattern: "x..x..x.x......." },
  lagos: { label: "Lagos afrobeat", guest: "brass", guestLabel: "afrobeat horns", accent: "bell", accentPattern: "x.x.xx.x.x.x...." },
  johannesburg: { label: "Johannesburg amapiano", guest: "cityPopKeys", guestLabel: "amapiano keys", accent: "shaker", accentPattern: "xxxxxxxxxxxxxxxx" },
  seville: { label: "Seville flamenco", guest: "flamencoGuitar", guestLabel: "flamenco guitar", accent: "palmas", accentPattern: "..x..x..x.x.x..." },
  tokyo: { label: "Tokyo city pop", guest: "cityPopKeys", guestLabel: "city-pop keys" },
  seoul: { label: "Seoul K-pop", guest: "cityPopKeys", guestLabel: "bright K-pop synths", accent: "clave", accentPattern: "..x...x...x...x." },
  mumbai: { label: "Mumbai Bollywood", guest: "strings", guestLabel: "Bollywood strings" },
  istanbul: { label: "Istanbul makam", guest: "oud", guestLabel: "saz-style pluck" },
};

const ACCENT_LABEL: Record<AccentVoice, string> = {
  bell: "bell", talkingDrum: "talking drum", darbuka: "darbuka", tabla: "tabla", taiko: "taiko", gong: "gong",
  frameDrum: "frame drum", rimshot: "rimshot", palmas: "palmas", clave: "clave", woodblock: "woodblock", shaker: "shaker",
};

export type CultureChoice = Culture & { signature: Signature | null };

export function cultureFor(cityId: string, country: string): CultureChoice {
  const base = REGIONS[COUNTRY_REGION[country] ?? "westEurope"];
  const signature = SIGNATURES[cityId] ?? null;
  if (!signature) return { ...base, signature: null };
  return {
    ...base,
    guest: signature.guest ?? base.guest,
    guestLabel: signature.guestLabel ?? base.guestLabel,
    accent: signature.accent ?? base.accent,
    accentLabel: signature.accent ? ACCENT_LABEL[signature.accent] : base.accentLabel,
    accentPattern: signature.accentPattern ?? base.accentPattern,
    signature,
  };
}

/** Share of the finished song that place traits (culture, biome, density) may take. */
export const PLACE_SHARE = 0.2;
